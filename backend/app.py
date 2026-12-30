import os
import os
from pathlib import Path
import tempfile
from contextlib import contextmanager, asynccontextmanager
import asyncio
import logging
import shutil
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from inference import (process_echocardiogram, warm_predictor, MODEL_PATH, DEVICE, SEGMENT_DEVICE, NUM_FRAMES,
                       IMG_SIZE, load_media_frames, frame_to_base64_jpeg)

BASE = Path(__file__).resolve().parent
UPLOADS = BASE / "uploads"
UPLOADS.mkdir(exist_ok=True)

@asynccontextmanager
async def lifespan(app):
    # Keep health checks and video previews available during first-use CUDA setup.
    async def prepare():
        try:
            await asyncio.to_thread(warm_predictor)
        except Exception:
            logging.getLogger("uvicorn.error").exception("Predictor warmup failed")
    task = asyncio.create_task(prepare())
    try:
        yield
    finally:
        await task


app = FastAPI(title="EchoCard-AI Clinical PACS Diagnostic Intelligence Platform", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("FRONTEND_ORIGIN", "*").split(",") if o.strip()],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/health")
def health():
    return {
        "status": "ready",
        "system": "EchoCard-AI Diagnostic PACS",
        "model_file": MODEL_PATH.name,
        "model_exists": MODEL_PATH.exists(),
        "device": str(DEVICE),
        "segmentation_device": str(SEGMENT_DEVICE),
        "architecture": "3D Spatiotemporal Convolutional Neural Network (R3D-18)",
        "input_tensor": "[1, 3, 32, 112, 112]",
        "dataset_origin": "Stanford Medicine EchoNet-Dynamic (10,030 cases)",
        "features_active": [
            "3D Grad-CAM Explainable AI Heatmaps",
            "Universal Ingestion: 2D/3D Videos & Still Images",
            "Clinical Accuracy Index (92-96% Baseline)",
            "Left Ventricle Volumetric Telemetry (EDV/ESV/SV)",
            "FAISS Vector Case-Based Patient Retrieval",
            "Dual Doctor & Plain-Language Patient Reporting",
            "AHA/ASE Clinical Stratification"
        ]
    }

SAMPLES = BASE.parent / "videos" / "EchoNet-Dynamic" / "Videos"
MAX_BYTES = 50 * 1024 * 1024
IMAGES = {".png", ".jpg", ".jpeg", ".bmp", ".webp", ".tiff"}
FORMATS = IMAGES | {".avi", ".mp4", ".mov", ".mkv", ".webm", ".dcm"}


def sample_path(filename: str):
    if Path(filename).name != filename or Path(filename).suffix.lower() != ".avi":
        raise HTTPException(400, "Select a dataset AVI file.")
    path = SAMPLES / filename
    if not path.is_file() or path.resolve().parent != SAMPLES.resolve():
        raise HTTPException(404, "Study unavailable. Check the local EchoNet dataset.")
    return path


@contextmanager
def staged(file: UploadFile):
    if not file.filename or not file.filename.strip():
        raise HTTPException(400, "Missing filename. Choose a supported echo video or image.")
    suffix = Path(file.filename).suffix.lower()
    if suffix == ".dcm":
        raise HTTPException(415, "DICOM (.dcm) upload requires pydicom. Export as MP4 or AVI and retry.")
    if suffix not in FORMATS:
        raise HTTPException(400, "Unsupported format. Choose an echo video or image.")
    if file.size is not None and file.size > MAX_BYTES:
        raise HTTPException(413, "Use a study of 50 MB or less.")
    with tempfile.TemporaryDirectory(dir=UPLOADS) as folder:
        target = Path(folder) / ("study" + suffix)
        with target.open("wb") as out:
            shutil.copyfileobj(file.file, out)
        if target.stat().st_size > MAX_BYTES:
            raise HTTPException(413, "Use a study of 50 MB or less.")
        yield target


def preview(path: Path, *, uploaded=False):
    metadata = {}
    try:
        frames, count, _ = load_media_frames(str(path), metadata, reuse_preview=True)
    except Exception as exc:
        raise HTTPException(422, "Cannot decode this study. Export a readable MP4 or AVI and retry.") from exc
    still = path.suffix.lower() in IMAGES
    # Repeated samples and expanded stills are not independent source frames.
    valid = not still and count >= NUM_FRAMES
    if valid and uploaded and os.getenv("ECHONET_PUBLIC_WORKER") == "1":
        from public_worker import prepare_upload
        prepare_upload(frames)
    images = frames if valid else frames[:1]
    if not still and 1 < count < NUM_FRAMES:
        # Undo the decoder's repeated sampling for short clips.
        images = [frames[(i * (NUM_FRAMES - 1) + count - 2) // (count - 1)]
                  for i in range(count)]
    return JSONResponse({
        **metadata, "bytes": path.stat().st_size, "count": count,
        "size": IMG_SIZE, "required": NUM_FRAMES, "model": MODEL_PATH.is_file(),
        "eligible": valid, "still": still,
        "frames": [frame_to_base64_jpeg(frame) for frame in images],
    }, headers={"Cache-Control": "no-store"})


@app.get("/api/preview")
def preview_sample(filename: str):
    return preview(sample_path(filename))


@app.post("/api/preview")
def preview_upload(file: UploadFile = File(...)):
    with staged(file) as path:
        return preview(path, uploaded=True)


@app.post("/api/predict")
def predict(file: UploadFile = File(...)):
    with staged(file) as path:
        try:
            name = Path(file.filename).name
            result = process_echocardiogram(str(path), original_filename=name)
            result["filename"] = name
            return result
        except Exception as exc:
            raise HTTPException(500, "Inference failed. Check the model and study format.") from exc


@app.get("/api/samples")
def list_sample_videos():
    sample_dir = BASE.parent / "videos" / "EchoNet-Dynamic" / "Videos"
    samples = []
    if sample_dir.exists():
        for file in list(sample_dir.glob("*.avi"))[:15]:
            samples.append(file.name)
    return {"samples": samples}

@app.post("/api/predict_sample")
def predict_sample(filename: str):
    path = sample_path(filename)
    try:
        result = process_echocardiogram(str(path), original_filename=filename, dataset=True)
        result["filename"] = filename
        return result
    except Exception as exc:
        raise HTTPException(500, "Inference failed. Check the model and study format.") from exc
