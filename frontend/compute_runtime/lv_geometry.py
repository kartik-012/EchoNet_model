"""Shared 224px LV probability grid to 112px scan coordinates."""
import numpy as np
import cv2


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
