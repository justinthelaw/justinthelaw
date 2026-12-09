"""Checkpointed CPU LoRA SFT for compound profile-QA, from the pinned Teapot base."""

from __future__ import annotations

import argparse
import hashlib
import json
import random
import time
from collections import defaultdict
from pathlib import Path

from .compound_data import ANSWER_POLICY, format_prompt, generate, score
from .config import PRIMARY_BASE_MODEL_ID, PRIMARY_BASE_MODEL_REVISION
from .provenance import (
    EXPECTED_LINEAGE_PIPELINE, LINEAGE_FILENAME, LINEAGE_SCHEMA_VERSION,
    canonical_json_sha256, directory_sha256, file_sha256,
)


BASE_WEIGHTS_SHA256 = "e8c0c3490aba7e36306280238bfb54f81853ce06f25f6e3fd573b28e8a1fd9e2"
BASE_CONFIG_SHA256 = "ca8176c4979b1d26ff8498e32156cf85d98285189d21b5cb3c5bb4a4add9cef2"
BASE_TOKENIZER_SHA256 = "f5dfec163765e18e270537fe896c49f5fad74db1525641d9b255a3008b999596"


def validate_local_base(path: Path) -> None:
    for name, expected in (
        ("model.safetensors", BASE_WEIGHTS_SHA256),
        ("config.json", BASE_CONFIG_SHA256),
        ("tokenizer.json", BASE_TOKENIZER_SHA256),
    ):
        with (path / name).open("rb") as stream:
            actual = hashlib.file_digest(stream, "sha256").hexdigest()
        if actual != expected:
            raise ValueError(f"{name} does not match the pinned Teapot revision.")


def arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--steps", type=int, default=120)
    parser.add_argument("--checkpoint-every", type=int, default=24)
    parser.add_argument("--threads", type=int, default=6)
    parser.add_argument("--seed", type=int, default=29)
    parser.add_argument("--max-input", type=int, default=ANSWER_POLICY["contextLimit"])
    parser.add_argument("--learning-rate", type=float, default=0.0006)
    parser.add_argument("--validation-size", type=int, default=32)
    parser.add_argument("--eval-batch-size", type=int, choices=(1, 2, 4), default=4)
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--evaluate", action="store_true")
    parser.add_argument("--merge", type=Path)
    parser.add_argument("--float32", action="store_true")
    return parser.parse_args()


def main() -> None:
    args = arguments()
    import torch
    from peft import LoraConfig, PeftModel, get_peft_model
    from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

    torch.set_num_threads(args.threads)
    torch.set_num_interop_threads(1)
    torch.manual_seed(args.seed)
    rng = random.Random(args.seed)
    checkpoint = args.output / "progress.pt"
    selected_checkpoint = args.output / "best.pt"
    if (checkpoint.exists() or selected_checkpoint.exists()) and not (args.resume or args.evaluate):
        raise RuntimeError("Output already has a checkpoint; use --resume or a new directory.")
    resume_checkpoint = checkpoint if checkpoint.is_file() else selected_checkpoint
    if args.resume and not resume_checkpoint.is_file():
        raise FileNotFoundError(resume_checkpoint)
    if args.evaluate and not selected_checkpoint.is_file():
        raise FileNotFoundError(selected_checkpoint)
    args.output.mkdir(parents=True, exist_ok=True)
    if args.model:
        validate_local_base(args.model)
        source = str(args.model.resolve())
        kwargs = {"local_files_only": True}
    else:
        source = PRIMARY_BASE_MODEL_ID
        kwargs = {"revision": PRIMARY_BASE_MODEL_REVISION}
    dtype = torch.float32 if args.float32 else torch.bfloat16
    tokenizer = AutoTokenizer.from_pretrained(source, trust_remote_code=False, **kwargs)
    # T5 uses relative positions. This is a candidate budget, not a release claim.
    tokenizer.model_max_length = args.max_input
    model = AutoModelForSeq2SeqLM.from_pretrained(
        source, trust_remote_code=False, dtype=dtype, **kwargs
    )
    if not model.config.is_encoder_decoder or model.config.model_type != "t5":
        raise ValueError("Expected the pinned T5 encoder-decoder base.")
    encoder = "|".join(str(i) for i in range(max(0, model.config.num_layers - 3), model.config.num_layers))
    decoder = "|".join(str(i) for i in range(max(0, model.config.num_decoder_layers - 5), model.config.num_decoder_layers))
    lora = LoraConfig(
        r=16, lora_alpha=32, lora_dropout=0.03, task_type="SEQ_2_SEQ_LM",
        target_modules=rf"(?:encoder\.block\.(?:{encoder})|decoder\.block\.(?:{decoder}))\..*\.(?:q|v)",
        base_model_name_or_path=PRIMARY_BASE_MODEL_ID,
        revision=PRIMARY_BASE_MODEL_REVISION,
    )
    model = get_peft_model(model, lora)
    model.peft_config["default"].base_model_name_or_path = PRIMARY_BASE_MODEL_ID
    trainable = {name: p for name, p in model.named_parameters() if p.requires_grad}
    print(f"CPU {dtype}, {sum(p.numel() for p in trainable.values()):,} trainable parameters", flush=True)
    optimizer = torch.optim.AdamW(trainable.values(), lr=args.learning_rate)
    rows = generate()
    splits = defaultdict(list)
    for row in rows:
        splits[row["split"]].append(row)
    digest = hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()
    contract = {"dataset": digest, "seed": args.seed, "max_input": args.max_input,
                "dtype": str(dtype), "base": PRIMARY_BASE_MODEL_REVISION,
                "learning_rate": args.learning_rate, "validation_size": args.validation_size}
    start, best = 0, float("inf")

    def restore(state: dict) -> None:
        if state["contract"] != contract:
            raise RuntimeError("Dataset or training configuration differs from the checkpoint.")
        with torch.no_grad():
            for name, tensor in state["adapter"].items():
                trainable[name].copy_(tensor)

    if args.resume:
        state = torch.load(resume_checkpoint, map_location="cpu", weights_only=True)
        restore(state)
        optimizer.load_state_dict(state["optimizer"])
        start, best = state["step"], state["best"]
        if selected_checkpoint.exists():
            selected = torch.load(selected_checkpoint, map_location="cpu", weights_only=True)
            if selected["contract"] != contract:
                raise RuntimeError("Best checkpoint differs from the current training contract.")
            best = min(best, selected["best"])
        rng.setstate(state["rng"])
        torch.set_rng_state(state["torch_rng"])

    def encode(row: dict, compact: bool = False) -> tuple[dict, torch.Tensor]:
        evidence = {section for section, _ in row["evidence"]}
        included = evidence | {"identity"} if compact and evidence else None
        source_text = format_prompt(row, included)
        tokens = tokenizer(source_text, return_tensors="pt", truncation=False)
        if tokens["input_ids"].shape[-1] > args.max_input:
            raise ValueError("Prompt would truncate; reduce context, not the question.")
        labels = tokenizer(text_target=row["answer"], return_tensors="pt", truncation=False)["input_ids"]
        return tokens, labels

    def eval_rows(sample: list[dict], generate_answers: bool = False) -> dict:
        model.eval()
        sum_loss, count, outputs = 0.0, 0, []
        # Keep checkpoint-selection loss per example for exact resume parity.
        batch_size = args.eval_batch_size if generate_answers else 1
        with torch.no_grad():
            for offset in range(0, len(sample), batch_size):
                batch = sample[offset:offset + batch_size]
                encoded = [encode(row) for row in batch]
                inputs = tokenizer.pad(
                    [{key: values[0].tolist() for key, values in item.items()}
                     for item, _ in encoded],
                    padding=True,
                    return_tensors="pt",
                )
                labels = torch.nn.utils.rnn.pad_sequence(
                    [target[0] for _, target in encoded], batch_first=True, padding_value=-100
                )
                loss = model(**inputs, labels=labels, use_cache=False).loss.item()
                tokens = int(labels.ne(-100).sum())
                sum_loss += loss * tokens
                count += tokens
                if generate_answers:
                    ids = model.generate(
                        **inputs, do_sample=False, max_new_tokens=128, repetition_penalty=1.5
                    )
                    answers = tokenizer.batch_decode(ids, skip_special_tokens=True)
                    outputs.extend(
                        {
                            "question": row["question"], "answer": answer,
                            "pass": score(row, answer), "input_tokens": int(mask.sum()),
                        }
                        for row, answer, mask in zip(batch, answers, inputs["attention_mask"])
                    )
                    if offset == 0 or offset % 20 == 0:
                        print(f"Test generation {offset+len(batch)}/{len(sample)}", flush=True)
        return {"loss": sum_loss / count, "examples": len(sample), "outputs": outputs}

    validation = splits["validation"][:4] + random.Random(19).sample(
        splits["validation"][4:], min(args.validation_size, len(splits["validation"]) - 4)
    )
    if args.evaluate:
        selected_hash = file_sha256(selected_checkpoint)
        selected = torch.load(selected_checkpoint, map_location="cpu", weights_only=True)
        if selected_hash != file_sha256(selected_checkpoint):
            raise RuntimeError("Selected checkpoint changed while loading it.")
        restore(selected)
        report = eval_rows(splits["test"], generate_answers=True)
        report["provenance"] = {
            "checkpoint_step": selected["step"],
            "checkpoint_sha256": selected_hash,
            "dataset_sha256": digest,
            "evaluation_prompt_sha256": canonical_json_sha256(
                [format_prompt(row) for row in splits["test"]]
            ),
            "split": "test",
            "base_model": PRIMARY_BASE_MODEL_ID,
            "base_model_revision": PRIMARY_BASE_MODEL_REVISION,
            "generation": {"max_new_tokens": 128, "do_sample": False,
                           "repetition_penalty": 1.5, "dtype": str(dtype)},
            "scorer": {"name": "compound-score", "version": 2},
        }
        report_path = args.output / "test-results.json"
        temporary = report_path.with_suffix(".tmp")
        temporary.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        temporary.replace(report_path)
        print(f"Test: {report['loss']:.4f}; {sum(r['pass'] for r in report['outputs'])}/{report['examples']} passed", flush=True)
        if args.merge:
            output = args.merge.resolve()
            run = args.output.resolve()
            if output == run or output in run.parents or run in output.parents:
                raise ValueError("Merge output must be disjoint from the training run.")
            output.mkdir(parents=True, exist_ok=False)
            adapter = run / f"checkpoint-{selected['step']}"
            adapter.mkdir(exist_ok=False)
            model.save_pretrained(adapter, safe_serialization=True)
            tokenizer.save_pretrained(adapter)
            model.merge_and_unload().save_pretrained(output, safe_serialization=True)
            tokenizer.save_pretrained(output)
            lineage = {
                "schema_version": LINEAGE_SCHEMA_VERSION,
                "pipeline": EXPECTED_LINEAGE_PIPELINE,
                "base_model": PRIMARY_BASE_MODEL_ID,
                "base_model_revision": PRIMARY_BASE_MODEL_REVISION,
                "adapter_model_id": str(adapter),
                "adapter_checkpoint": adapter.name,
                "adapter_model_sha256": directory_sha256(adapter),
                "merged_model_sha256": directory_sha256(output),
            }
            (output / LINEAGE_FILENAME).write_text(
                json.dumps(lineage, sort_keys=True, indent=2) + "\n", encoding="utf-8"
            )
        return

    groups = [[], []]
    for row in splits["train"]:
        groups[int(len(row["topics"]) > 1 or (bool(row["topics"]) and row["unknown"]))].append(row)
    started = time.monotonic()
    window = []
    for step in range(start + 1, args.steps + 1):
        model.train()
        # Oversample compositions without excluding prior single- and multi-turn behavior.
        row = rng.choice(groups[int(step % 4 != 0)])
        inputs, labels = encode(row, compact=step % 5 != 0)
        loss = model(**inputs, labels=labels, use_cache=False).loss
        if not torch.isfinite(loss).item():
            raise RuntimeError("Non-finite training loss.")
        loss.backward()
        torch.nn.utils.clip_grad_norm_(trainable.values(), 1.0, error_if_nonfinite=True)
        optimizer.step()
        optimizer.zero_grad(set_to_none=True)
        window.append(float(loss.detach()))
        if step == 1 or step % 8 == 0:
            print(f"step={step} train_loss={sum(window)/len(window):.4f} elapsed_s={time.monotonic()-started:.1f}", flush=True)
            window.clear()
        if step % args.checkpoint_every == 0 or step == args.steps:
            val = eval_rows(validation)["loss"]
            print(f"step={step} validation_loss={val:.4f}", flush=True)
            state = {"contract": contract, "step": step, "best": min(val, best),
                     "adapter": {name: p.detach() for name, p in trainable.items()},
                     "optimizer": optimizer.state_dict(), "rng": rng.getstate(),
                     "torch_rng": torch.get_rng_state()}
            for path in [*([selected_checkpoint] if val < best else []), checkpoint]:
                temporary = path.with_suffix(".tmp")
                torch.save(state, temporary)
                temporary.replace(path)
            best = min(best, val)


if __name__ == "__main__":
    main()
