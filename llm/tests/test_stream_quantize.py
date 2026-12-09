"""Verify streamed dynamic quantization of staged T5-style weight graphs."""

from pathlib import Path

import pytest

onnx = pytest.importorskip("onnx")
np = pytest.importorskip("numpy")
ort = pytest.importorskip("onnxruntime")

from llm.persona.stream_quantize import quantize_graph


@pytest.mark.parametrize("signed", [True, False])
def test_external_transposed_weights_are_quantized_and_embedded(tmp_path: Path, signed: bool):
    weights = np.array([[0.3, -0.5, 0.8], [0.7, 0.2, -0.3]], dtype=np.float32)
    tensor = onnx.numpy_helper.from_array(weights, "w")
    x = onnx.helper.make_tensor_value_info("x", onnx.TensorProto.FLOAT, [None, 3])
    out = onnx.helper.make_tensor_value_info("y", onnx.TensorProto.FLOAT, [None, 2])
    graph = onnx.helper.make_graph(
        [
            onnx.helper.make_node("Transpose", ["w"], ["w_t"], perm=[1, 0]),
            onnx.helper.make_node("MatMul", ["x", "w_t"], ["y"]),
        ],
        "staged", [x], [out], initializer=[tensor],
    )
    source, target = tmp_path / "staged.onnx", tmp_path / "browser.onnx"
    onnx.save_model(
        onnx.helper.make_model(graph, opset_imports=[onnx.helper.make_opsetid("", 18)]),
        source, save_as_external_data=True, all_tensors_to_one_file=True,
        location="weights.data", size_threshold=0,
    )
    assert quantize_graph(source, target, signed=signed) == 1
    result = onnx.load(target, load_external_data=False)
    assert not any(onnx.external_data_helper.uses_external_data(w) for w in result.graph.initializer)
    assert not any(n.op_type == "Transpose" for n in result.graph.node)
    assert any(n.op_type == "MatMulInteger" for n in result.graph.node)
    dtype = onnx.TensorProto.INT8 if signed else onnx.TensorProto.UINT8
    assert any(w.data_type == dtype and list(w.dims) == [3, 2] for w in result.graph.initializer)
    instance = ort.InferenceSession(str(target), providers=["CPUExecutionProvider"])
    values = np.array([[0.7, -1.3, 0.2], [-1.0, 1.8, 2.2]], dtype=np.float32)
    actual, = instance.run(None, {"x": values})
    np.testing.assert_allclose(actual, values @ weights.T, atol=0.02, rtol=0)
