import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np

from hosted_r3d import HostedR3D


class ReferenceFeaturesTest(unittest.TestCase):
    def test_only_exact_public_input_uses_saved_features(self):
        with tempfile.TemporaryDirectory() as tmp:
            embeddings = {}
            model = HostedR3D(Path(tmp) / "dummy.pt", embeddings)
            model.reference_dir.mkdir(parents=True)
            clip = np.zeros((32, 112, 112, 3), np.float32)
            cam = np.ones((4, 7, 7), np.float32)
            features = np.array([[1, 2]], np.float32)
            np.savez(model.reference_key(clip), score=.4, cam=cam, embedding=features)
            with patch.object(model, "_forward", return_value=(.6, cam)) as compute:
                score, result = model.predict_with_cam(clip)
                self.assertEqual(score, .4)
                np.testing.assert_array_equal(result, cam)
                np.testing.assert_array_equal(embeddings["embedding"], features)
                compute.assert_not_called()
                clip[-1, -1, -1, -1] = 1
                self.assertEqual(model.predict_with_cam(clip)[0], .6)
                compute.assert_called_once_with(clip)
                self.assertEqual(len(list(model.reference_dir.iterdir())), 1)
