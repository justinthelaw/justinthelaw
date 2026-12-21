# LLM Pipeline Instructions

Use the [repository documentation style](../AGENTS.md#documentation-style).

CPU and NVIDIA training, evaluation, and browser Profile-QA model promotion. See [root instructions](../AGENTS.md) and [system flow](../docs/DIAGRAMS.md).
Generated datasets, checkpoints, weights, ONNX files, and reports stay ignored.

## Scope and Inputs

- Run commands from the repository root with the `llm.persona` package;
  use `PYTHONPATH=.` if needed. Keep the package namespaced and its directory
  named `persona` so Python's standard `profile` module remains available.
- Keep existing artifact names (`profile_qa*.jsonl`, reports, lineage markers),
  provenance schemas, and Hugging Face IDs stable; they identify releases,
  independently of the Python package name.
- Facts live only in `src/config/public-profile.json`, shared with the browser.
  Keep generic section IDs ordered identity, current_role, experience, projects,
  education, recommendations, skills, interests. Names/employers belong in facts
  and keywords; keep browser priorities/keywords aligned with evaluation terms.
- `identity.subject` supplies names and pronouns. Update `persona/synthetic_data.py`
  templates when changed facts invalidate employer, school, product, or role
  references. Every grouped QA entry selects a named `termGroup` per evidence
  fact with minimum terms required by every variant. Missing selectors and broad
  `all_evidence_terms` scoring are rejected.

## Environments and Checks

Use repository-pinned Python (`.python-version`) and uv
(`.github/workflows/llm.test.yml`). The GPU path requires visible NVIDIA devices or container passthrough. CUDA-enabled PyTorch wheels suffice without `nvcc` unless a dependency compiles CUDA extensions. The CPU path needs no CUDA. The smaller export environment uses
native `torch.export` and ONNX Runtime, without Optimum.

```bash
uv python install
uv venv llm/.venv
uv pip sync --python llm/.venv --require-hashes llm/requirements.lock
uv venv llm/.venv-export
uv pip sync --python llm/.venv-export --require-hashes llm/requirements-export.lock
. llm/.venv/bin/activate
python -m pytest llm/tests
```

- Regenerate each affected hash lock after a manifest change; commit it with
  the manifest. Resolve against the pinned Python and CI uv; retain existing
  pins unless the change needs an upgrade.

```bash
uv pip compile --python-version 3.14 --generate-hashes \
  --output-file llm/requirements.lock llm/requirements.txt
uv pip compile --python-version 3.14 --generate-hashes \
  --output-file llm/requirements-export.lock llm/requirements-export.txt
```

- If the lock check fails, inspect the manifest/lock diff, recompile the
  affected lock using the commands above, then recreate it with `uv pip sync
  --require-hashes` using the intended virtual environment. If resolution fails,
  report the conflicting requirement or package-index error; don't bypass
  hashes, loosen a pin, or update the other environment to get green.
- Keep Accelerate >=1.15 to exclude PYSEC-2026-3804. Dependency setup and audits
  use package indexes; tests set `HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1` in CI.
- The training suite and export contract use local fixtures. Tiny-T5 tests
  cover numerical outputs, cached decoding, shapes, cache names, quantization,
  and embedded weights without downloading model weights or training on a GPU.

## Pipeline Commands

```bash
python -m llm.persona.gpu_health
python -m llm.persona.synthetic_data --output llm/data/profile_qa.jsonl
python -m llm.persona.train_lora --dataset llm/data/profile_qa.jsonl
python -m llm.persona.evaluate \
  --dataset llm/data/profile_qa.jsonl --model-id teapotai/teapotllm \
  --split test --output llm/reports/profile_qa_eval_baseline_test.json
python -m llm.persona.evaluate \
  --dataset llm/data/profile_qa.jsonl \
  --model-id llm/checkpoints/teapot-profile-qa-lora/checkpoint-400 \
  --split validation --output llm/reports/profile_qa_eval_candidate_validation.json
python -m llm.persona.evaluate \
  --dataset llm/data/profile_qa.jsonl \
  --model-id llm/checkpoints/teapot-profile-qa-lora/checkpoint-400 \
  --split test --output llm/reports/profile_qa_eval_candidate_test.json
python -m llm.persona.merge_adapter \
  --adapter-model-id llm/checkpoints/teapot-profile-qa-lora/checkpoint-400 \
  --output-dir llm/merged/teapot-profile-qa
llm/.venv-export/bin/python -m llm.persona.export_onnx --output-dir llm/onnx/candidate
python -m llm.persona.prepare_hf_artifacts \
  --model-browser-dir llm/onnx/candidate/browser \
  --lineage-file llm/merged/teapot-profile-qa/teapot_profile_qa_lineage.json \
  --release-date YYYY-MM-DD
```

- For targeted continuation, pass `--adapter-model-id` to `llm.persona.train_lora`
  with a disjoint `--output-dir`; an example continuation uses `--max-steps 160`,
  `--learning-rate 7e-5`, and `--lr-scheduler-type constant_with_warmup`.
  Publishing requires explicit authorization; then use:

```bash
python -m llm.persona.publish --repo-id justinthelaw/teapot-profile-qa-browser-1024 \
  --artifact-dir llm/hf/model
python -m llm.persona.publish --repo-type dataset \
  --repo-id justinthelaw/profile-qa-synthetic-public-v1 --artifact-dir llm/hf/dataset
```

## Artifact Safeguards

- Use only `teapotai/teapotllm` and its pinned revision. Every PEFT checkpoint and
  final adapter records that base; continuation, resume, evaluation, generation,
  merge, and packaging reject missing or different metadata. Improve data, LoRA,
  checkpoints, or packaging if the context gate fails; do not switch base models.
- Merge output must be disjoint from input, including symlink resolutions;
  replace valid output trees to exclude stale files. Export only verified local
  merged weights. `persona/native_t5_onnx.py` produces `encoder_model.onnx` and
  `decoder_model_merged.onnx`; cards use `pipeline_tag: text2text-generation`.
- Reports bind canonical dataset SHA-256, exact formatted prompts, split, base
  revision, model digest, generation settings/implementation, and scoring
  schema/normalized-token digest. Packaging recomputes metrics from saved
  predictions with the current scorer. Prediction bundles require exact model,
  dataset, split, IDs, prompts, settings, and implementation; stale/plain mappings
  fail. Use `--save-predictions-json` and verified `--predictions-json` for reuse.
- Merge records revision and adapter/model hashes. Export verifies lineage and
  contents at FP, quantized, and browser stages; quantization binds its exact FP
  input digest. Public lineage uses portable labels and excludes private paths
  from payloads and digests. Browser markers must match actual files.
- Packaging requires publishable provenance. Validation/test reports identify
  the same adapter or merged representation and match the dataset, live prompts,
  revision, checkpoint label, and model digests. Output cannot overlap datasets,
  reports, lineage, browser artifacts, or the selected checkpoint.
- Recovery with `--skip-export`/`--skip-quantize` requires valid stage lineage and
  digests; reject quantized outputs from another FP export even with identical
  merged lineage. Regenerate stale/legacy files instead of relabeling them.
- Derive latest train/best validation loss from the lineage-selected checkpoint's
  `trainer_state.json` and LoRA settings from digest-validated `adapter_config.json`.
  Omit unverified hardware, optimizer, quantization, and batch-size claims.
  Per-module rank/alpha, DoRA/RS-LoRA, trained bias, and extra saved modules fail
  closed. Require ISO `--release-date YYYY-MM-DD`; invalid or stale provenance
  stops preparation before payload replacement.

## Promotion Gate

Do not change browser `MODEL_ID` or default `MODEL_CONTEXT_LIMIT` until every gate
passes. Packaging checks metric gates before replacing either payload.

| Gate | Requirement |
| --- | --- |
| GPU/training | GPU health passes; local NVIDIA training finishes with 8GB-safe defaults |
| Loss | Eval loss <=0.12; recent training-loss windows <=0.05; split-isolated validation |
| Context | Accepts 1024-token prompts without truncating below 1024 |
| Baseline | Test macro score improves >=15% over the current Teapot baseline |
| Refusal | >=95% on validation and test |
| Multi-turn | >=80% on validation and test |
| Browser | 900-1024 token smoke in desktop Chromium and Mobile Chrome; no worker crash |
| ONNX | Both int8/uint8 variants; all tensor data embedded, no external sidecars |

## CPU compound-QA candidate

Use this experimental path on a CPU cloud VM with AVX-512 BF16 and about
10 GiB RAM. It trains a new adapter on the pinned Teapot base, not on the
deployed ONNX files. Use `--float32` for a CPU without native BF16, and keep
that setting unchanged on resume.

```bash
python -m llm.persona.compound_data --output llm/data/compound_qa.jsonl
python -m llm.persona.train_cpu --output llm/runs/compound --steps 144 \
  --checkpoint-every 48 --validation-size 36
python -m llm.persona.train_cpu --output llm/runs/compound --validation-size 36 \
  --evaluate --merge llm/merged/compound
python -m llm.persona.export_cpu llm/merged/compound llm/onnx/compound-browser
```

- `--model` accepts only a local download matching the pinned weight,
  configuration, and tokenizer hashes. Recipes and raw checkpoints stay local.
- Checkpoints use the validation split; `--resume` continues an interrupted
  run. `--evaluate --merge llm/merged/compound` evaluates the selected
  checkpoint and saves merged tensors and tokenizer for local export.
- The staged exporter releases each full-precision graph before exporting the
  next and quantizes one static weight matrix at a time. Intermediate tensors
  stay local; final int8/uint8 files embed
  weights and share decoder initializers. Validate these candidates before upload.
- Report answer completeness, refusal, chronological accuracy, and the three
  loss splits. Use the deployed int8 browser model as a separate baseline.
- Use a Hugging Face PR for experimental artifacts; verify hashes and set
  `NEXT_PUBLIC_PROFILE_MODEL_PREVIEW=1` at build time to test the pinned
  1,280-token candidate. The default still uses the released 512-token
  tokenizer. Preview publication does not clear the promotion gate.
