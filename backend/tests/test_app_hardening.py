"""Regression tests for API hardening and safe error handling. Run from backend/."""
import io
import unittest
from unittest.mock import patch

from fastapi import HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

import app as api_app


class AppHardeningTests(unittest.TestCase):
    def test_cors_does_not_combine_wildcard_with_credentials(self):
        cors = next(m for m in api_app.app.user_middleware if m.cls is CORSMiddleware)
        if "*" in cors.kwargs.get("allow_origins", []):
            self.assertFalse(cors.kwargs.get("allow_credentials"))

    def test_dicom_upload_rejected_with_415(self):
        with self.assertRaises(HTTPException) as ctx:
            api_app.preview_upload(UploadFile(io.BytesIO(b"DICM"), filename="study.dcm", size=4))
        self.assertEqual(ctx.exception.status_code, 415)

    def test_predict_sample_wraps_unexpected_error_as_500(self):
        with patch.object(api_app, "sample_path", return_value="dummy.avi"), \
                patch.object(api_app, "process_echocardiogram", side_effect=RuntimeError("boom")):
            with self.assertRaises(HTTPException) as ctx:
                api_app.predict_sample("dummy.avi")
        self.assertEqual(ctx.exception.status_code, 500)
        self.assertNotIn("boom", ctx.exception.detail)
