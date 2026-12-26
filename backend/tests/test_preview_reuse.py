import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import cv2
import numpy as np

import inference


class PreviewReuseTests(unittest.TestCase):
    def test_public_demo_uses_original_decoder_and_limits(self):
        with patch.dict("os.environ", ECHONET_PUBLIC="1"), \
                patch.object(inference, "_preview_frames") as cache, \
                patch.object(inference, "_sample_long_video") as fast, \
                patch.object(cv2, "VideoCapture") as capture:
            capture.return_value.get.return_value = 2000
            capture.return_value.read.return_value = (True, np.zeros((3000, 3000, 3), np.uint8))
            with self.assertRaisesRegex(ValueError, "public demo limits"):
                inference.load_media_frames("demo.webm", {}, reuse_preview=True)
            fast.assert_not_called()
            cache.store.assert_not_called()

    def test_long_clip_matches_sequential_read_even_with_incorrect_count(self):
        with tempfile.TemporaryDirectory() as directory:
            path = str(Path(directory) / "long.avi")
            writer = cv2.VideoWriter(path, cv2.VideoWriter_fourcc(*"MJPG"), 25, (64, 48))
            self.assertTrue(writer.isOpened())
            for i in range(971):
                writer.write(np.full((48, 64, 3), (i % 256, i // 4, 55), dtype=np.uint8))
            writer.release()
            capture = cv2.VideoCapture
            def count_hint(hint):
                cap = capture(path)
                wrapped = Mock(wraps=cap)
                wrapped.get.side_effect = lambda prop: hint if prop == cv2.CAP_PROP_FRAME_COUNT else cap.get(prop)
                return wrapped

            with patch.object(cv2, "VideoCapture", return_value=count_hint(0)):
                reference = inference.load_media_frames(path)
            for hint in (970, 971, 972):
                readers = [count_hint(hint)]
                if hint != 971:
                    readers.append(capture(path))
                with self.subTest(hint=hint), patch.object(cv2, "VideoCapture", side_effect=readers) as opened:
                    metadata = {}
                    result = inference.load_media_frames(path, metadata)
                    self.assertEqual(opened.call_count, 1 if hint == 971 else 2)
                    self.assertEqual(result[1:], reference[1:])
                    np.testing.assert_array_equal(result[0], reference[0])
                    self.assertEqual(metadata, {"width": 64, "height": 48, "fps": 25})

    def test_reuses_only_identical_bytes_and_format_once(self):
        with tempfile.TemporaryDirectory() as directory:
            original = Path(directory) / "preview.avi"
            uploaded = Path(directory) / "inference.avi"
            writer = cv2.VideoWriter(str(original), cv2.VideoWriter_fourcc(*"MJPG"), 25, (128, 128))
            self.assertTrue(writer.isOpened())
            for i in range(43):
                writer.write(np.full((128, 128, 3), (i, 5*i, 255-i), dtype=np.uint8))
            writer.release()
            uploaded.write_bytes(original.read_bytes())
            baseline = inference.load_media_frames(str(original))
            with patch.object(inference, "_preview_frames", inference.PreviewFrames()), \
                    patch.object(inference, "_decode_media", wraps=inference._decode_media) as decode:
                inference.load_media_frames(str(original), {}, reuse_preview=True)
                cached = inference.load_media_frames(str(uploaded), reuse_preview=True)
                self.assertEqual(decode.call_count, 1)
                self.assertEqual(baseline[1:], cached[1:])
                np.testing.assert_array_equal(baseline[0], cached[0])
                inference.load_media_frames(str(uploaded), reuse_preview=True)
                self.assertEqual(decode.call_count, 2)

    def test_cache_misses_and_expiration(self):
        cache = inference.PreviewFrames()
        cache.store((".avi", b"a"), "first")
        self.assertIsNone(cache.take((".webm", b"a")))
        self.assertIsNone(cache.take((".avi", b"b")))
        cache.store((".avi", b"b"), "second")
        self.assertIsNone(cache.take((".avi", b"a")))
        with patch("inference.time.monotonic", return_value=float("inf")):
            cache.expire()
        self.assertIsNone(cache.take((".avi", b"b")))

    def test_gpu_memory_pressure_retries_on_cpu(self):
        import lv_mask
        import torch
        frames = [object()]
        with patch.object(lv_mask, "_segment", side_effect=[torch.cuda.OutOfMemoryError(), ["ok"]]) as run, \
                patch.object(torch.cuda, "empty_cache"):
            self.assertEqual(lv_mask.segment(frames, torch.device("cuda")), ["ok"])
            run.assert_called_with(frames, torch.device("cpu"))
