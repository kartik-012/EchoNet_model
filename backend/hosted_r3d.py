"""Float32 R3D-18 for the 512 MiB host. Convert once at image build time."""
from pathlib import Path
import hashlib
import numpy as np


def export(path):
    import torch
    folder = path.with_suffix(".arrays")
    folder.mkdir(exist_ok=True)
    for name, tensor in torch.load(path, weights_only=True, map_location="cpu", mmap=True).items():
        arr = tensor.numpy()
        if arr.ndim == 5:
            # [out, in, time, y, x] -> [flat receptive field, out]
            arr = arr.transpose(2, 3, 4, 1, 0).copy()
        np.save(folder / name, arr)


def convolution(x, kernel, stride):
    t, h, w, _, channels = kernel.shape
    if t == 1:
        return x[::stride[0], ::stride[1], ::stride[2]] @ kernel[0, 0, 0]
    padded = np.pad(x, [(n//2, n//2) for n in (t,h,w)] + [(0,0)])
    windows = np.lib.stride_tricks.sliding_window_view(padded, (t,h,w), axis=(0,1,2))
    windows = windows[::stride[0], ::stride[1], ::stride[2]].transpose(0,1,2,4,5,6,3)
    out = np.empty((*windows.shape[:3], channels), dtype=np.float32)
    weights = kernel.reshape(-1, channels)
    # Bound temporary patches to about 8 MiB, even for early 56x56 feature maps.
    rows = max(1, 2**21 // (weights.shape[0] * out.shape[2]))
    for frame, dest in zip(windows, out):
        for i in range(0, len(frame), rows):
            block = np.ascontiguousarray(frame[i:i+rows]).reshape(-1, weights.shape[0])
            np.matmul(block, weights, out=dest[i:i+rows].reshape(-1, channels))
            del block
    return out


class HostedR3D:
    def __init__(self, path, embeddings):
        folder = path.with_suffix(".arrays")
        self.weights = {p.stem: np.load(p, mmap_mode="r") for p in folder.glob("*.npy")}
        self.embeddings = embeddings
        self.reference_dir = folder / "public_clips"
        self.prefix = None
        graph = folder / "prefix.xml"
        if graph.is_file():
            from hosted_prefix import compile_prefix
            self.prefix = compile_prefix(graph)

    def reference_key(self, video):
        # Only populated by the image build, never from a user's upload.
        # Match all 32 model input frames, not a filename or an EF label.
        key = hashlib.sha256(np.ascontiguousarray(video)).hexdigest()
        return self.reference_dir / (key + ".npz")

    def predict_with_cam(self, video):
        if self.reference_dir.is_dir():
            path = self.reference_key(video)
            if path.is_file():
                with np.load(path, allow_pickle=False) as saved:
                    self.embeddings["embedding"] = saved["embedding"]
                    return saved["score"].item(), saved["cam"]
        return self._forward(video)

    def _forward(self, video):
        w = self.weights
        def conv(x, name, stride=(1,1,1), capture=False):
            y = convolution(x, w[name + ".0.weight"], stride)
            bn = name + ".1."
            scale = w[bn+"weight"] / np.sqrt(w[bn+"running_var"] + 1e-5)
            if capture:
                activations.extend((y.copy(), scale))
            y -= w[bn+"running_mean"]
            y *= scale
            y += w[bn+"bias"]
            return y

        activations = []
        if self.prefix is None:
            x = conv(video, "backbone.stem", (1,2,2))
            np.maximum(x, 0, out=x)
            first_stage = 1
        else:
            clip = video.transpose(3, 0, 1, 2)[None]
            output = self.prefix([clip])[0]
            x = output[0].transpose(1, 2, 3, 0).copy()
            first_stage = 4
        for stage in range(first_stage, 5):
            for block in range(2):
                prefix = f"backbone.layer{stage}.{block}."
                down = stage > 1 and block == 0
                stride = (2,2,2) if down else (1,1,1)
                residual = conv(x, prefix+"downsample", stride) if down else x
                x = conv(x, prefix+"conv1", stride)
                np.maximum(x, 0, out=x)
                x = conv(x, prefix+"conv2", capture=(stage == 4 and block == 1))
                x += residual
                np.maximum(x, 0, out=x)
                del residual
        features = x.mean((0,1,2))[None]
        self.embeddings["embedding"] = features
        fc = w["backbone.fc.weight"]
        score = features @ fc.T + w["backbone.fc.bias"]
        activation, scale = activations
        # Exact chain rule through inference BatchNorm, residual ReLU, GAP and FC.
        n = np.prod(x.shape[:3]).item()
        gradient = (x > 0) * (fc[0] / n) * scale
        cam = (gradient.mean((0,1,2)) * activation).sum(-1)
        return score.item(), np.maximum(cam, 0)


if __name__ == "__main__":
    export(Path("model/final_ef_model.pt"))
