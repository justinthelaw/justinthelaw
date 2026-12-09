"""Export and quantize one T5 graph per process to bound host memory."""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


STAGES = ("encoder", "initial", "cached")
DTYPES = ("int8", "uint8")


def _run(stage: str, source: Path, target: Path) -> None:
    if stage.startswith("export-"):
        from .native_t5_onnx import export_t5

        export_t5(source, target, stage=stage.removeprefix("export-"))
        return

    if stage.startswith("quantize-"):
        from onnxruntime.quantization import QuantType, quantize_dynamic

        dtype = stage.removeprefix("quantize-")
        weight_type = QuantType.QInt8 if dtype == "int8" else QuantType.QUInt8
        quantize_dynamic(
            model_input=str(source),
            model_output=str(target),
            weight_type=weight_type,
            use_external_data_format=False,
        )
        return

    import onnx
    from .native_t5_onnx import _merge_decoders

    dtype = stage.removeprefix("merge-")
    initial = onnx.load(source / f"initial-{dtype}.onnx", load_external_data=False)
    cached = onnx.load(source / f"cached-{dtype}.onnx", load_external_data=False)
    merged = _merge_decoders(initial, cached)
    onnx.save_model(merged, target)


def export(model: Path, output: Path) -> None:
    model, output = model.resolve(), output.absolute()
    if output.exists() or output == model or model in output.parents or output in model.parents:
        raise ValueError("Output must be a new directory disjoint from the input model.")
    from .export_onnx import ensure_teapot_export_model, reject_external_data_files
    from .provenance import public_lineage_fields

    lineage = ensure_teapot_export_model(str(model))
    output.parent.mkdir(parents=True, exist_ok=True)
    environment = dict(os.environ, ORT_DISABLE_TELEMETRY="1")
    environment.setdefault("OMP_NUM_THREADS", "4")

    def stage(name: str, source: Path, destination: Path) -> None:
        print(f"{name}: {source.name} -> {destination.name}", flush=True)
        subprocess.run(
            [sys.executable, "-m", __spec__.name, str(source), str(destination), "--stage", name],
            env=environment, check=True,
        )

    with tempfile.TemporaryDirectory(prefix="profile-qa-export-", dir=output.parent) as temp:
        scratch = Path(temp)
        public = scratch / "browser"
        (public / "onnx").mkdir(parents=True)
        for graph in STAGES:
            fp = scratch / graph
            fp.mkdir()
            stage(f"export-{graph}", model, fp)
            for dtype in DTYPES:
                target = (
                    public / "onnx" / f"encoder_model_{dtype}.onnx" if graph == "encoder"
                    else scratch / f"{graph}-{dtype}.onnx"
                )
                stage(f"quantize-{dtype}", fp / f"{graph}.onnx", target)
            shutil.rmtree(fp)
        for dtype in DTYPES:
            stage(f"merge-{dtype}", scratch, public / "onnx" / f"decoder_model_merged_{dtype}.onnx")
        for name in ("config.json", "generation_config.json", "special_tokens_map.json",
                     "spiece.model", "tokenizer.json", "tokenizer_config.json"):
            if (model / name).is_file():
                shutil.copy2(model / name, public / name)
            elif name in {"config.json", "tokenizer.json", "tokenizer_config.json"}:
                raise FileNotFoundError(model / name)
        reject_external_data_files(public)
        (public / "profile_qa_provenance.json").write_text(
            json.dumps(public_lineage_fields(lineage.data), sort_keys=True, indent=2) + "\n",
            encoding="utf-8",
        )
        public.rename(output)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--stage", choices=[
        *(f"export-{graph}" for graph in STAGES),
        *(f"{action}-{dtype}" for action in ("quantize", "merge") for dtype in DTYPES),
    ])
    args = parser.parse_args()
    if args.stage:
        _run(args.stage, args.source, args.output)
    else:
        export(args.source, args.output)


if __name__ == "__main__":
    main()
