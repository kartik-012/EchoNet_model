import json
import os
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException


class HostedReferences(unittest.TestCase):
    def setUp(self):
        with patch.dict(os.environ):
            import hosted
        self.api = hosted

    def test_only_allowlisted_clips_are_opened(self):
        for name in ('other.avi', '../CAMUS0082.avi', 'CAMUS0082.avi/..', ''):
            with self.assertRaises(HTTPException) as error:
                self.api.reference_prediction(name)
            self.assertEqual(error.exception.status_code, 404)

    def test_published_frames_and_independent_reference_values(self):
        names = self.api.samples()['samples']
        self.assertEqual(len(names), 3)
        for name in names:
            path = self.api.reference_path(name)
            self.assertTrue(path.is_file())
            preview = json.loads(self.api.reference_preview(name).body)
            self.assertTrue(preview['eligible'])
            self.assertEqual(len(preview['frames']), 32)
            published = path.parents[2] / 'frontend' / 'public' / 'references' / (name+'.json')
            bundled = json.loads(published.read_text())
            self.assertEqual(preview['count'], bundled['count'])
            self.assertEqual(len(bundled['frames']), 32)
            with patch.object(self.api, 'process_echocardiogram', return_value={'predicted_ef': 49.25}) as predict:
                result = self.api.reference_prediction(name)
                predict.assert_called_once_with(str(path), original_filename=name)
                self.assertEqual(result['predicted_ef'], 49.25)
                self.assertEqual(result['actual_ef'], self.api.REFERENCES[name])
