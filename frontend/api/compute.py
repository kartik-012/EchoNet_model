"""FP32 compute for the public demo. Only fixed-size RGB arrays enter this route."""
import os
os.environ["ECHONET_LOW_MEMORY"] = "1"
os.environ["ECHONET_PUBLIC"] = "1"
os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "protocol_whitelist;file|format_whitelist;avi,mov,matroska"
os.environ["OPENBLAS_NUM_THREADS"] = "1"
import hashlib
import json
import sys
import io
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
    from hosted_prefix import build_prefix, compile_prefix
    cv2.setNumThreads(1)
    with ThreadPoolExecutor(2) as pool:
        data = b"".join(pool.map(part, range(2)))
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError("weight mismatch")
    weights = {}
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        for name, (entry, shape) in json.loads((runtime / "weights.json").read_text()).items():
            a = np.frombuffer(z.read(entry), dtype="<f4").reshape(shape)
            if a.ndim == 5:
                a = a.transpose(2, 3, 4, 1, 0).copy()
            weights[name] = a if a.flags.writeable else a.copy()
    del data
    lv = compile_prefix(runtime / "model" / "hosted_lv.onnx")
    engine = HostedR3D(runtime / "ef.pt", {})
    engine.prefix = compile_prefix(build_prefix(weights.__getitem__))
    engine.weights = {k:v for k,v in weights.items() if k.startswith(("backbone.layer4.", "backbone.fc."))}
    model = (engine, lv)


def compute(raw):
    import numpy as np
    from hosted_lv import segment
    rgb = np.frombuffer(raw, np.uint8).reshape(32,112,112,3)
    engine, lv = model
    score, cam = engine._forward(rgb.astype(np.float32) / 255.0)
    return dict(score=score, cam=cam.tolist(), embedding=engine.embeddings.pop("embedding").tolist(),
                contours=segment(np.ascontiguousarray(rgb[..., ::-1]), lv))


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

    def study(self):
        from study import decode, analyze
        try:
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length <= 4194304:
                return self.reply(413, {"error":"size"})
            start = time.perf_counter()
            video = self.rfile.read(length)
            compression = self.headers.get("X-Echo-Compression")
            if compression in ("deflate", "delta-deflate"):
                limit = 50 * 1024 * 1024
                inflater = zlib.decompressobj()
                video = inflater.decompress(video, limit + 1)
                if len(video) > limit or not inflater.eof or inflater.unused_data:
                    return self.reply(400, {"error":"invalid compressed study"})
                if compression == "delta-deflate":
                    import numpy as np
                    video = np.cumsum(np.frombuffer(video, np.uint8), dtype=np.uint8).tobytes()
            preview, frames = decode(video)
        except Exception as exc:
            print("decode failure", type(exc).__name__, getattr(exc, "errno", None))
            return self.reply(422, {"error":"decode"})
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson")
        self.send_header("Cache-Control", "private, no-store, no-transform")
        self.end_headers()
        self.line(preview)
        if preview["eligible"]:
            try:
                with lock:
                    prepare()
                    report = analyze(frames, preview["count"], compute, start)
            except Exception as exc:
                print("report failure", type(exc).__name__, exc.__traceback__.tb_lineno)
                report = {"error": "report"}
            self.line(report)

    def line(self, obj):
        self.wfile.write(json.dumps(obj, allow_nan=False, separators=(",", ":")).encode() + b"\n")
        self.wfile.flush()

    def do_POST(self):
        if self.headers.get("X-Echo-Study") == "1":
            return self.study()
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
