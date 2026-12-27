"""Compact binary LV segmentation for the public CPU service."""
import base64
from functools import lru_cache
from pathlib import Path
import cv2
import numpy as np
from lv_geometry import contour


@lru_cache(maxsize=1)
def network():
    model = Path(__file__).parent / "model" / "hosted_lv.onnx"
    return cv2.dnn.readNetFromONNX(str(model))


def segment(frames, compiled=None):
    # The caller holds _inference_lock: never share DNN input between studies.
    net = network() if compiled is None else None
    results = []
    for frame in frames:
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        if gray.max() == gray.min():
            results.append(None)
            continue
        blob = cv2.dnn.blobFromImage(gray, scalefactor=1/255.0)
        if compiled is None:
            net.setInput(blob)
            logits = net.forward()[0, 0]
        else:
            logits = compiled([blob])[0][0, 0]
        # Zero is the 0.5 probability boundary for binary logits.
        field = cv2.resize(logits, (224,224), interpolation=cv2.INTER_LINEAR)
        results.append(contour(field >= 0))
    return results


def region(points):
    mask = np.zeros((112,112), np.uint8)
    if points:
        cv2.fillPoly(mask, [np.rint(np.asarray(points)*16).astype(np.int32)], 1, shift=4)
    return mask.astype(bool)


def annotated(image, points):
    frame = image.copy()
    if points:
        vertices = np.rint(np.asarray(points)*16).astype(np.int32)
        cv2.polylines(frame, [vertices], True, (255,230,92), 1, cv2.LINE_AA, shift=4)
    return frame


def composite(image, heatmap):
    """Reuse the exact time-interpolated PNG and preserve pixels outside the mask."""
    raw = base64.b64decode(heatmap.split(",")[1])
    rgba = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_UNCHANGED)
    alpha = rgba[:, :, 3:] * (0.4 / 255)
    overlay = np.rint(image*(1-alpha) + rgba[:, :, :3]*alpha).astype(np.uint8)
    return "data:image/png;base64," + base64.b64encode(cv2.imencode(".png", overlay)[1]).decode()
