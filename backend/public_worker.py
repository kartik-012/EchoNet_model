"""Optional FP32 worker for the public deployment. Never send names or metadata."""
import hashlib
import threading
import time
from concurrent.futures import ThreadPoolExecutor
import json
import logging
import os
import urllib.request
import zlib

import numpy as np


_pool = ThreadPoolExecutor(max_workers=1)
_lock = threading.Lock()
_pending = None


def _expire(future):
    global _pending
    with _lock:
        if _pending and _pending[1] is future:
            _pending = None


def prepare_upload(bgr):
    """Start once per new upload. Keep only one short-lived, single-use future."""
    global _pending
    if os.getenv("ECHONET_PUBLIC_WORKER") != "1":
        return
    rgb = np.ascontiguousarray(np.asarray(bgr)[..., ::-1])
    key = hashlib.sha256(rgb).digest()
    with _lock:
        if _pending and not _pending[1].done():
            return  # Don't queue videos under load.
        future = _pool.submit(_request, rgb)
        _pending = (key, future)
    timer = threading.Timer(60, _expire, args=(future,))
    timer.daemon = True
    timer.start()


def try_compute(frames, model, embeddings):
    global _pending
    if os.getenv("ECHONET_PUBLIC_WORKER") != "1" or model.reference_key(frames).is_file():
        return None
    rgb = np.rint(frames * 255).astype(np.uint8)
    key = hashlib.sha256(rgb).digest()
    future = None
    with _lock:
        if _pending and _pending[0] == key:
            future = _pending[1]
            _pending = None
    start = time.monotonic()
    result = future.result() if future else _request(rgb)
    if result is None:
        return None
    score, cam, contours, embedding, duration = result
    embeddings["embedding"] = embedding
    # Include overlapping model work in the reported processing duration.
    overlap = max(0, duration - (time.monotonic() - start))
    return score, cam, contours, overlap


def _request(rgb):
    start = time.monotonic()
    try:
        payload = zlib.compress(rgb.tobytes(), 1)
        request = urllib.request.Request(
            "https://echonet-kartik-012.vercel.app/api/compute",
            data=payload, headers={"Content-Type": "application/octet-stream"})
        with urllib.request.urlopen(request, timeout=9) as response:
            result = json.loads(response.read(524288))
        score = float(result["score"])
        cam = np.asarray(result["cam"], dtype=np.float32)
        embedding = np.asarray(result["embedding"], dtype=np.float32)
        contours = result["contours"]
        if (not np.isfinite(score) or cam.shape != (4, 7, 7) or not np.isfinite(cam).all()
                or embedding.shape != (1, 512) or not np.isfinite(embedding).all()
                or not isinstance(contours, list) or len(contours) != 32):
            raise ValueError("invalid inference response")
        for points in contours:
            if points is not None:
                p = np.asarray(points, dtype=float)
                if p.ndim != 2 or p.shape[1] != 2 or len(p) < 5 or not ((0 <= p) & (p <= 112)).all():
                    raise ValueError("invalid contour")
        return score, cam, contours, embedding, time.monotonic() - start
    except Exception as error:
        logging.warning("Using local inference after worker failure (%s)", type(error).__name__)
        return None
