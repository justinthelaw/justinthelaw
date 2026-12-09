"""Quantize static T5 MatMul weights one initializer at a time."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper
from onnx.external_data_helper import load_external_data_for_tensor, uses_external_data


def _weight_matrix(
    tensor: onnx.TensorProto, source_directory: Path, transpose: bool,
) -> np.ndarray:
    if uses_external_data(tensor):
        data = {item.key: item.value for item in tensor.external_data}
        file = (source_directory / data["location"]).resolve()
        if not file.is_relative_to(source_directory.resolve()):
            raise ValueError("External tensors must stay inside the graph directory.")
        matrix = np.memmap(
            file, dtype="<f4", mode="r", offset=int(data.get("offset", "0")),
            shape=tuple(tensor.dims),
        )
    else:
        matrix = numpy_helper.to_array(tensor)
    return matrix.T if transpose else matrix


def _quantize(weights: np.ndarray, signed: bool) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    minimum, maximum = min(float(weights.min()), 0), max(float(weights.max()), 0)
    if not np.isfinite((minimum, maximum)).all():
        raise ValueError("Cannot quantize non-finite weights.")
    dtype = np.int8 if signed else np.uint8
    qmin, qmax = (-127, 127) if signed else (0, 255)
    scale = max(abs(minimum), abs(maximum)) / 127 if signed else (maximum - minimum) / 255
    scale = np.float32(scale or 1.0)
    zero = np.asarray(0 if signed else np.clip(np.rint(-minimum / scale), qmin, qmax), dtype=dtype)
    scaled = np.divide(weights, scale)
    np.rint(scaled, out=scaled)
    scaled += zero
    np.clip(scaled, qmin, qmax, out=scaled)
    return scaled.astype(dtype), np.asarray(scale), zero


def quantize_graph(source: Path, target: Path, *, signed: bool) -> int:
    """Save a self-contained graph without ever materializing all FP32 weights."""
    model = onnx.load(source, load_external_data=False)
    graph = model.graph
    weights = {item.name: item for item in graph.initializer}
    producers = {name: node for node in graph.node for name in node.output}
    nodes = []
    quantized = {}
    activations = {}
    folded = set()
    for index, node in enumerate(graph.node):
        rhs = node.input[1] if node.op_type == "MatMul" and not node.domain else None
        transpose = False
        source_name = rhs
        if rhs in producers:
            producer = producers[rhs]
            if (producer.op_type == "Transpose" and not producer.domain
                    and len(producer.input) == 1
                    and list(next((attr.ints for attr in producer.attribute if attr.name == "perm"), [1, 0])) == [1, 0]):
                transpose = True
                source_name = producer.input[0]
        weight = weights.get(source_name)
        if weight is None or weight.data_type != TensorProto.FLOAT or len(weight.dims) != 2:
            nodes.append(node)
            continue
        if transpose:
            folded.add(rhs)
        prefix = f"profileqa_q{index}"
        if rhs not in quantized:
            values = _quantize(_weight_matrix(weight, source.parent, transpose), signed)
            names = tuple(f"{prefix}_weight_{kind}" for kind in ("data", "scale", "zero"))
            graph.initializer.extend(numpy_helper.from_array(array, name) for name, array in zip(names, values))
            quantized[rhs] = names
        lhs = node.input[0]
        if lhs not in activations:
            names = tuple(f"{prefix}_input_{kind}" for kind in ("data", "scale", "zero"))
            nodes.append(helper.make_node("DynamicQuantizeLinear", [lhs], names))
            activations[lhs] = names
        a, a_scale, a_zero = activations[lhs]
        b, b_scale, b_zero = quantized[rhs]
        nodes.extend((
            helper.make_node("MatMulInteger", [a, b, a_zero, b_zero], [f"{prefix}_acc"]),
            helper.make_node("Cast", [f"{prefix}_acc"], [f"{prefix}_float"], to=TensorProto.FLOAT),
            helper.make_node("Mul", [a_scale, b_scale], [f"{prefix}_scale"]),
            helper.make_node("Mul", [f"{prefix}_float", f"{prefix}_scale"], list(node.output)),
        ))
    if not quantized:
        raise ValueError("No constant float MatMul weights found.")
    references = {name for node in nodes for name in node.input}
    references.update(item.name for item in graph.output)
    nodes = [
        node for node in nodes
        if not (node.op_type == "Transpose" and node.output[0] in folded
                and node.output[0] not in references)
    ]
    required = {name for node in nodes for name in node.input}
    required.update(item.name for item in graph.output)
    kept = [item for item in graph.initializer if item.name in required]
    del graph.initializer[:]
    for item in kept:
        if uses_external_data(item):
            load_external_data_for_tensor(item, str(source.parent))
            item.data_location = TensorProto.DEFAULT
            del item.external_data[:]
        graph.initializer.append(item)
    del graph.node[:]
    graph.node.extend(nodes)
    onnx.save_model(model, target)
    onnx.checker.check_model(str(target))
    return len(quantized)
