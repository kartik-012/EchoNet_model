"""Decode one bounded upload with the same FFmpeg sampling as the hosted API."""
import json
import os
import tempfile
from pathlib import Path

import cv2
import numpy as np

import inference


class FlatL2:
    """Exact exhaustive search of the bundled IndexFlatL2 without FAISS binaries."""
    def __init__(self):
        path = inference.INDEX_PATH
        data = path.read_bytes()
        if data[:4] != b"IxF2" or len(data) != 45 + 150 * 512 * 4:
            raise ValueError("unexpected reference index")
        self.vectors = np.frombuffer(data, "<f4", offset=45).reshape(150, 512)

    def search(self, embedding, k):
        distances = ((self.vectors - embedding)**2).sum(axis=1)
        top = np.argsort(distances)[:k]
        return distances[top][None], top[None]


def decode(data):
    # No filename, persistent file, network streams or playlist formats.
    cv2.setNumThreads(1)
    fd = os.memfd_create("study") if hasattr(os, "memfd_create") else None
    with (os.fdopen(fd, "wb") if fd is not None else tempfile.NamedTemporaryFile()) as stream:
        stream.write(data)
        stream.flush()
        path = f"/proc/self/fd/{fd}" if fd is not None else stream.name
        cap = cv2.VideoCapture(path, cv2.CAP_FFMPEG)
        try:
            if not cap.isOpened():
                raise ValueError("unsupported format")
            fps = cap.get(cv2.CAP_PROP_FPS)
            frames = []
            while True:
                ok, frame = cap.read()
                if not ok:
                    break
                h, w = frame.shape[:2]
                if len(frames) >= 1800 or w*h > 8388608:
                    raise ValueError("too large")
                frames.append(cv2.resize(frame, (112,112)))
        finally:
            cap.release()
    count = len(frames)
    if not count:
        raise ValueError("empty video")
    samples = [frames[i] for i in np.linspace(0, count-1, min(count,32), dtype=int)]
    return dict(count=count, width=w, height=h, fps=fps if 0 < fps < 10000 else None,
                bytes=len(data), size=112, required=32, model=True, eligible=count>=32,
                still=False, frames=[inference.frame_to_base64_jpeg(f) for f in samples]), samples


def analyze(frames, count, compute, start):
    if inference._faiss_index is None:
        inference._faiss_index = FlatL2()
        inference._reference_metadata = json.loads(inference.META_PATH.read_text())
    result = compute(np.asarray(frames)[..., ::-1].tobytes())
    inference._embedding_holder["embedding"] = np.asarray(result["embedding"], np.float32)
    try:
        return inference.build_report(
            frames, count, "Apical 4-Chamber (A4C) Cineloop", result["score"],
            np.asarray(result["cam"], np.float32), (None,None,result["contours"]), start)
    finally:
        inference._embedding_holder.clear()
