"""Optional FP32 worker for the public deployment. Never send names or metadata."""
import json
import logging
import os
import urllib.request
import zlib

import numpy as np


def try_compute(frames, model, embeddings):
    if os.getenv("ECHONET_PUBLIC_WORKER") != "1" or model.reference_key(frames).is_file():
        return None
    try:
        rgb = np.rint(frames * 255).astype(np.uint8)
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
        embeddings["embedding"] = embedding
        return score, cam, contours
    except Exception as error:
        logging.warning("Using local inference after worker failure (%s)", type(error).__name__)
        return None
