"""FP32 compute for the public demo. Only fixed-size RGB arrays enter this route."""
import os
os.environ["OPENBLAS_NUM_THREADS"] = "1"
import hashlib
import json
import sys
import shutil
import tempfile
import threading
import time
import urllib.request
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler
from pathlib import Path

runtime = Path(__file__).resolve().parents[1] / "compute_runtime"
sys.path.insert(0, str(runtime))
lock = threading.Lock()
model = None
size = 32 * 112 * 112 * 3
digest = "e8d2a61dad8aed5e119e0c144e539751d887dd6d10c124f024090a5f8a86f84c"


def part(i):
    url = f"https://echonet-kartik-012.vercel.app/weights/{digest}-{i}.dat"
    with urllib.request.urlopen(url, timeout=15) as response:
        return response.read(67000000)


def prepare():
    global model
    if model is not None:
        return
    import numpy as np
    import cv2
    from hosted_r3d import HostedR3D
    from hosted_prefix import export_prefix
    from hosted_lv import network
    cv2.setNumThreads(1)
    folder = Path(tempfile.gettempdir()) / "echonet-v1"
    if folder.exists():
        shutil.rmtree(folder)
    folder.mkdir()
    path = folder / "ef.pt"
    arrays = path.with_suffix(".arrays")
    arrays.mkdir()
    with ThreadPoolExecutor(2) as pool, path.open("wb") as f:
        for data in pool.map(part, range(2)):
            f.write(data)
    with path.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != digest:
            raise ValueError("weight mismatch")
    with zipfile.ZipFile(path) as z:
        for name, (entry, shape) in json.loads((runtime / "weights.json").read_text()).items():
            a = np.frombuffer(z.read(entry), dtype="<f4").reshape(shape)
            if a.ndim == 5:
                a = a.transpose(2, 3, 4, 1, 0).copy()
            np.save(arrays / name, a)
    path.unlink()
    export_prefix(arrays)
    network()
    model = HostedR3D(path, {})


def compute(raw):
    import numpy as np
    from hosted_lv import segment
    rgb = np.frombuffer(raw, np.uint8).reshape(32,112,112,3)
    score, cam = model._forward(rgb.astype(np.float32) / 255.0)
    return dict(score=score, cam=cam.tolist(), embedding=model.embeddings.pop("embedding").tolist(),
                contours=segment(np.ascontiguousarray(rgb[..., ::-1])))


class handler(BaseHTTPRequestHandler):
    def reply(self, status, data):
        body = json.dumps(data, allow_nan=False, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.run_model(None)

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length < size + 4096:
                raise ValueError
            decoder = zlib.decompressobj()
            raw = decoder.decompress(self.rfile.read(length), size + 1)
            if len(raw) != size or not decoder.eof or decoder.unused_data:
                raise ValueError
        except (ValueError, zlib.error):
            return self.reply(400, {"error":"invalid clip"})
        self.run_model(raw)

    def run_model(self, raw):
        start = time.monotonic()
        try:
            with lock:
                prepare()
                result = compute(raw) if raw is not None else {"ready":True}
        except Exception as exc:
            print("compute failure", type(exc).__name__, str(exc)[:160])
            return self.reply(503, {"error":type(exc).__name__, "errno":getattr(exc,"errno",None),
                                    "line":exc.__traceback__.tb_next.tb_lineno if exc.__traceback__.tb_next else 0})
        result["ms"] = round((time.monotonic()-start)*1000)
        self.reply(200, result)
