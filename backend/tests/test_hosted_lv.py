import base64
import unittest

import cv2
import numpy as np

from hosted_lv import annotated, composite, region, segment
from inference import attention_sequence


def decode(image):
    raw = base64.b64decode(image.split(",")[1])
    return cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_UNCHANGED)


class TestHostedLV(unittest.TestCase):
    def test_per_frame_clip_and_missing_mask(self):
        frames = [region([[i,15],[i+12,10],[i+30,30],[i+25,66],[i,55]])
                  for i in range(32)]
        frames[13] = region(None)
        maps, scores = attention_sequence(np.ones((4,7,7),np.float32), frames)
        self.assertEqual(len(maps), 32)
        image = np.full((112,112,3), 128, np.uint8)
        for i, src in enumerate(maps):
            pixels = decode(src)
            self.assertTrue(np.array_equal(pixels[:,:,3] > 0, frames[i]))
            self.assertFalse(pixels[~frames[i]].any())
            overlay = decode(composite(image,src))
            np.testing.assert_array_equal(overlay[~frames[i]], image[~frames[i]])
        self.assertEqual(scores[13], 1.0)  # activity graph still uses the full grid

    def test_blank_frames_never_receive_a_contour(self):
        blank = np.zeros((112,112,3), np.uint8)
        self.assertEqual(segment([blank]*32), [None]*32)
        np.testing.assert_array_equal(annotated(blank, None), blank)

    def test_live_model_frame_order(self):
        # Synthetic motion checks the deployed ONNX artifact, not clinical accuracy.
        images = []
        for x in [52,65]:
            frame = np.zeros((112,112,3),np.uint8)
            cv2.ellipse(frame, (x,47), (17,28), -10,0,360,(180,180,180),5)
            images.append(frame)
        results = segment(images + images[::-1])
        self.assertEqual(results[:2], results[2:][::-1])
        self.assertNotEqual(results[0], results[1])
