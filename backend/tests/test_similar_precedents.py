"""Unit tests for precedent formatting and LV contour guards. Run from backend/."""
import unittest

import cv2
import numpy as np

from inference import build_similar_precedents
from lv_geometry import contour


class SimilarPrecedentsAndContourTests(unittest.TestCase):
    def test_maps_actual_similar_cases_keys(self):
        items = build_similar_precedents([
            {
                "case_id": "0XABC.avi",
                "actual_ef": 54.26,
                "similarity_score": "98.4%",
                "clinical_cohort": "Preserved LVEF",
            }
        ])
        self.assertEqual(items, [{
            "reference_id": "0XABC.avi",
            "confirmed_ef": "54.3%",
            "similarity": "98.4%",
            "outcome": "Preserved LVEF",
        }])

    def test_empty_similar_cases_uses_default_precedents(self):
        items = build_similar_precedents([])
        self.assertEqual(len(items), 3)
        self.assertEqual(items[0]["reference_id"], "0X539A371D00A8183E")

    def test_contour_rejects_empty_and_oversized_masks(self):
        self.assertIsNone(contour(np.zeros((224, 224), dtype=np.float32)))
        self.assertIsNone(contour(np.ones((224, 224), dtype=np.float32)))

    def test_contour_extracts_valid_ellipse_in_112_coords(self):
        mask = np.zeros((224, 224), dtype=np.float32)
        cv2.ellipse(mask, (112, 112), (40, 60), 0, 0, 360, 1.0, -1)
        pts = contour(mask)
        self.assertIsNotNone(pts)
        self.assertGreaterEqual(len(pts), 5)
        arr = np.asarray(pts)
        self.assertTrue((arr >= 0).all() and (arr <= 112).all())