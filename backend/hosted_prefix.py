"""Build the CPU graph for the high-resolution portion of the hosted R3D-18."""
from pathlib import Path

import numpy as np


def build_prefix(weight):
    import openvino as ov
    from openvino import opset13 as op

    def conv(src, name, strides=(1, 1, 1)):
        # The tiled runtime stores its filters as [T, H, W, input, output].
        kernel = weight(name + ".0.weight")
        pad = [n // 2 for n in kernel.shape[:3]]
        filt = op.constant(kernel.transpose(4, 3, 0, 1, 2).copy())
        out = op.convolution(src, filt, list(strides), pad, pad, [1, 1, 1])

        def channel(key):
            return weight(name + ".1." + key).reshape(1, -1, 1, 1, 1)

        scale = channel("weight") / np.sqrt(channel("running_var") + 1e-5)
        return (out - channel("running_mean")) * scale + channel("bias")

    data = op.parameter([1, 3, 32, 112, 112], np.float32)
    x = op.relu(conv(data, "backbone.stem", (1, 2, 2)))
    # Stage 4 contains the Grad-CAM target and most of the weights. Leave it
    # in the existing mmap runtime so the free service fits its memory limit.
    for stage in range(1, 4):
        for block in range(2):
            prefix = f"backbone.layer{stage}.{block}."
            down = stage > 1 and block == 0
            stride = (2, 2, 2) if down else (1, 1, 1)
            residual = conv(x, prefix + "downsample", stride) if down else x
            x = op.relu(conv(x, prefix + "conv1", stride))
            x = op.relu(conv(x, prefix + "conv2") + residual)
    return ov.Model([x], [data])


def export_prefix(folder: Path):
    import openvino as ov
    graph = build_prefix(lambda name: np.load(folder / (name + ".npy"), allow_pickle=False))
    ov.save_model(graph, str(folder / "prefix.xml"), compress_to_fp16=False)


def compile_prefix(path):
    import openvino as ov

    return ov.Core().compile_model(str(path) if isinstance(path, Path) else path, "CPU", {
        "INFERENCE_PRECISION_HINT": "f32",
        "NUM_STREAMS": "1",
        "INFERENCE_NUM_THREADS": 1,
        "ENABLE_CPU_PINNING": False,
    })


def check_export():
    """Reject a deployment if the compiled graph changes the reference result."""
    from hosted import reference_path
    from inference import get_model, load_media_frames

    model, _ = get_model()
    frames, _, _ = load_media_frames(str(reference_path("CAMUS0134.avi")))
    video = np.asarray(frames, dtype=np.float32)[..., ::-1] / 255.0
    with np.load(model.reference_key(video), allow_pickle=False) as baseline:
        # Bypass the public clip cache to exercise the fresh-upload path.
        score, cam = model._forward(video)
        np.testing.assert_allclose(score, baseline["score"], atol=1e-5)
        np.testing.assert_allclose(cam, baseline["cam"], atol=1e-7, rtol=1e-4)


if __name__ == "__main__":
    export_prefix(Path("model/final_ef_model.arrays"))
