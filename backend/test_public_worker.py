"""Offline contract checks for the optional compute service."""
import io
import json
import unittest
import zlib
from unittest.mock import Mock, patch

import numpy as np

from public_worker import try_compute, prepare_upload


class WorkerTests(unittest.TestCase):
    def setUp(self):
        self.model = Mock()
        self.model.reference_key.return_value.is_file.return_value = False
        self.frames = np.arange(32*112*112*3, dtype=np.uint8).reshape(32,112,112,3)
        self.video = self.frames.astype(np.float32) / 255
        self.result = dict(score=.54, embedding=[[0]*512], contours=[None]*32,
                           cam=np.ones((4,7,7)).tolist())

    @patch.dict("os.environ", ECHONET_PUBLIC_WORKER="1")
    @patch("urllib.request.urlopen")
    def test_lossless_rgb_and_fallback(self, fetch):
        holder = {}
        fetch.return_value = io.BytesIO(json.dumps(self.result).encode())
        prepare_upload(self.frames[..., ::-1])
        score, cam, contours, _ = try_compute(self.video, self.model, holder)
        fetch.assert_called_once()
        self.assertEqual(zlib.decompress(fetch.call_args.args[0].data), self.frames.tobytes())
        self.assertEqual((score, cam.shape, len(contours)), (.54, (4,7,7), 32))
        self.assertEqual(holder.pop("embedding").shape, (1,512))
        self.result["contours"].pop()
        fetch.return_value = io.BytesIO(json.dumps(self.result).encode())
        self.assertIsNone(try_compute(self.video, self.model, holder))
        fetch.side_effect = TimeoutError
        self.assertIsNone(try_compute(self.video, self.model, holder))
        self.assertFalse(holder)

    @patch.dict("os.environ", ECHONET_PUBLIC_WORKER="1")
    @patch("urllib.request.urlopen")
    def test_other_clip_cannot_consume_prepared_output(self, fetch):
        fetch.side_effect = [io.BytesIO(json.dumps(self.result).encode()), TimeoutError]
        prepare_upload(self.frames[..., ::-1])
        from public_worker import _pending
        _pending[1].result(timeout=3)
        other = self.video.copy()
        other[0,0,0,0] = 1
        self.assertIsNone(try_compute(other, self.model, {}))
        self.assertEqual(try_compute(self.video, self.model, {})[0], .54)
        self.assertEqual(fetch.call_count, 2)

    @patch("urllib.request.urlopen")
    def test_local_and_reference_skip_worker(self, fetch):
        with patch.dict("os.environ", ECHONET_PUBLIC_WORKER="0"):
            self.assertIsNone(try_compute(self.video, self.model, {}))
        with patch.dict("os.environ", ECHONET_PUBLIC_WORKER="1"):
            self.model.reference_key.return_value.is_file.return_value = True
            self.assertIsNone(try_compute(self.video, self.model, {}))
        fetch.assert_not_called()
