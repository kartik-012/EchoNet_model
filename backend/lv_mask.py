"""Frame-aligned LV cavity overlays from the bundled CAMUS checkpoint."""
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import torch
import torch.nn.functional as F


@lru_cache(maxsize=1)
def weights(device):
    path = Path(__file__).parent / "model" / "nnunet_checkpoint_best.pth"
    # Load tensor weights only. The training log contains NumPy scalar types.
    with torch.serialization.safe_globals([np.dtype, np._core.multiarray.scalar,
                                          np.dtypes.Float64DType, np.dtypes.Float32DType]):
        checkpoint = torch.load(path, weights_only=True, mmap=True, map_location="cpu")
    args = checkpoint["init_args"]
    plan = args["plans"]["configurations"][args["configuration"]]
    if (args["dataset_json"]["labels"].get("LV_Endocardium") != 1 or
            plan["architecture"]["arch_kwargs"]["n_stages"] != 8):
        raise ValueError("Unexpected segmentation checkpoint")
    # Exclude optimizer state, duplicated module aliases and auxiliary heads.
    return {k: v.to(device) for k, v in checkpoint["network_weights"].items()
            if k.startswith(("encoder.stages.", "decoder.stages.", "decoder.transpconvs.",
                             "decoder.seg_layers.6.")) and ".all_modules." not in k}


def predict(images, params):
    """Forward pass of the checkpoint's 8-stage 2D PlainConvUNet."""
    def pair(prefix):
        return params[prefix + ".weight"], params[prefix + ".bias"]

    def block(x, prefix, stride=1):
        for i in range(2):
            layer = f"{prefix}.convs.{i}"
            x = F.conv2d(x, *pair(layer + ".conv"), stride=stride if i == 0 else 1, padding=1)
            x = F.instance_norm(x, weight=params[layer + ".norm.weight"], bias=params[layer + ".norm.bias"])
            x = F.leaky_relu(x, inplace=True)
        return x

    skips = []
    x = images
    for i in range(8):
        x = block(x, f"encoder.stages.{i}.0", 2 if i else 1)
        skips.append(x)
    for i, skip in enumerate(reversed(skips[:-1])):
        x = F.conv_transpose2d(x, *pair(f"decoder.transpconvs.{i}"), stride=2)
        x = block(torch.cat((x, skip), dim=1), f"decoder.stages.{i}")
    return F.conv2d(x, *pair("decoder.seg_layers.6"))


def contour(probability):
    mask = (probability >= 0.5).astype(np.uint8)
    shapes, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not shapes:
        return None
    shape = max(shapes, key=cv2.contourArea)
    # Reject tiny islands and near-full-image masks. Never invent a missing frame.
    if not 0.01 < cv2.contourArea(shape) / mask.size < 0.55:
        return None
    points = cv2.approxPolyDP(shape, 1.3, True).reshape(-1, 2)
    if len(points) < 5:
        return None
    return ((points + 0.5) / 2).tolist()  # 224-square probability grid to 112-square scan


@torch.inference_mode()
def _segment(frames, device):
    params = weights(device)
    gray = np.stack([cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY) for frame in frames])
    scans = torch.as_tensor(gray, device=device, dtype=torch.float32)[:, None]
    maps = []
    with torch.autocast(device.type, enabled=False):
        for batch in scans.split(2):
            x = F.interpolate(batch, size=(640, 768), mode="bicubic", align_corners=False)
            std, mean = torch.std_mean(x, dim=(2, 3), keepdim=True)
            logits = predict((x - mean) / std.clamp_min(1e-6), params)
            small = F.interpolate(logits.float(), size=(224, 224), mode="bilinear", align_corners=False)
            maps.append(small.softmax(1)[:, 1])
    probabilities = torch.cat(maps).cpu().numpy()
    return [contour(p) if frame.std() > 0 else None for p, frame in zip(probabilities, gray)]


def segment(frames, device):
    try:
        return _segment(frames, device)
    except torch.cuda.OutOfMemoryError:
        if device.type != "cuda":
            raise
    # Leave the exception scope so the failed batch can be released first.
    torch.cuda.empty_cache()
    return _segment(frames, torch.device("cpu"))
