"""Export and quantize one T5 graph per process to bound host memory."""

from __future__ import annotations

import argparse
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
        from .stream_quantize import quantize_graph

        count = quantize_graph(source, target, signed=stage.endswith("-int8"))
        print(f"Quantized {count} static MatMul weights", flush=True)
        return

    import onnx
    from .native_t5_onnx import _merge_decoders

    dtype = stage.removeprefix("merge-")
    initial = onnx.load(source / f"initial-{dtype}.onnx", load_external_data=False)
    cached = onnx.load(source / f"cached-{dtype}.onnx", load_external_data=False)
    merged = _merge_decoders(initial, cached, validate=False)
    del initial, cached
    onnx.save_model(merged, target)
    del merged
    onnx.checker.check_model(str(target), full_check=True)


def export(model: Path, output: Path) -> None:
    from .export_onnx import (
        _require_disjoint_output, ensure_teapot_export_model, reject_external_data_files,
    )
    from .provenance import (
        ARTIFACT_DIGEST_FIELD, BROWSER_PARENT_ARTIFACT_STAGES, LINEAGE_FILENAME,
        canonical_json_sha256, file_sha256, validate_artifact_lineage, write_artifact_lineage,
    )

    if output.exists():
        raise ValueError("Output must be a new directory.")
    _require_disjoint_output(output, model, operation="Staged browser export")
    model, output = model.resolve(), output.resolve()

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
        fp_inventory = {}
        dtype_inventory = {dtype: {} for dtype in DTYPES}
        for graph in STAGES:
            fp = scratch / graph
            fp.mkdir()
            stage(f"export-{graph}", model, fp)
            fp_inventory[graph] = {name.name: file_sha256(name) for name in sorted(fp.iterdir())}
            for dtype in DTYPES:
                target = (
                    public / "onnx" / f"encoder_model_{dtype}.onnx" if graph == "encoder"
                    else scratch / f"{graph}-{dtype}.onnx"
                )
                stage(f"quantize-{dtype}", fp / f"{graph}.onnx", target)
                dtype_inventory[dtype][graph] = file_sha256(target)
            shutil.rmtree(fp)
        for dtype in DTYPES:
            target = public / "onnx" / f"decoder_model_merged_{dtype}.onnx"
            stage(f"merge-{dtype}", scratch, target)
            dtype_inventory[dtype]["merged-decoder"] = file_sha256(target)
        for name in ("config.json", "generation_config.json", "special_tokens_map.json",
                     "spiece.model", "tokenizer.json", "tokenizer_config.json"):
            if (model / name).is_file():
                shutil.copy2(model / name, public / name)
            elif name in {"config.json", "tokenizer.json", "tokenizer_config.json"}:
                raise FileNotFoundError(model / name)
        reject_external_data_files(public)
        # These digests bind the actual independently written graph files, including
        # the FP external tensors and both decoder branches before coalescing.
        import json

        inventory = {"onnx-fp": fp_inventory, **{f"onnx-{k}": v for k, v in dtype_inventory.items()}}
        (public / "stage-inventory.json").write_text(
            json.dumps(inventory, sort_keys=True, indent=2) + "\n", encoding="utf-8"
        )
        parent_digests = {key: canonical_json_sha256(value) for key, value in inventory.items()}
        write_artifact_lineage(
            public, source_lineage=lineage.data, stage="browser",
            parent_artifact_sha256s=parent_digests,
        )
        result = validate_artifact_lineage(
            public, source_lineage=lineage.data, stage="browser",
            parent_artifact_sha256s=parent_digests,
            required_parent_stages=BROWSER_PARENT_ARTIFACT_STAGES,
        )
        print(f"{LINEAGE_FILENAME}: {result[ARTIFACT_DIGEST_FIELD]}", flush=True)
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
