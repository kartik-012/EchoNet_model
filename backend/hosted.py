"""Public demo entry point. Only approved CAMUS cases can be opened without an upload."""
import asyncio
import json
import os
from pathlib import Path

os.environ.setdefault("OPENCV_IO_MAX_IMAGE_PIXELS", "16777216")
os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "protocol_whitelist;file|format_whitelist;avi,mov,matroska"
os.environ["ECHONET_PUBLIC"] = "1"
# Clones and local Docker runs must keep their studies on their own server.
if os.getenv("FRONTEND_ORIGIN") == "https://echonet-kartik-012.vercel.app":
    os.environ.setdefault("ECHONET_PUBLIC_WORKER", "1")

from fastapi import File, UploadFile, FastAPI, Request, HTTPException
from fastapi.responses import StreamingResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

from app import staged, MAX_BYTES, health, lifespan, predict, preview_upload, preview, process_echocardiogram
import cv2

# The free CPU quota is shared. Avoid a new pool of OpenCV workers for each
# small segmentation pass while BLAS is already doing the video convolutions.
cv2.setNumThreads(1)

PREFIX_PATH = Path(__file__).parent / "model/final_ef_model.arrays/prefix.xml"

# Compile once at startup, before accepting uploads. This avoids competing
# with the video decoder for memory during the first request.
if os.getenv("ECHONET_LOW_MEMORY") and PREFIX_PATH.is_file():
    from inference import get_model
    get_model()

app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
slots = asyncio.Semaphore(2)


@app.middleware("http")
async def guard(request: Request, call_next):
    if request.method == "POST":
        length = request.headers.get("content-length", "0" if request.url.path == "/api/predict_sample" else "")
        if not length.isdigit() or int(length) > MAX_BYTES + 65536:
            return JSONResponse({"detail": "Choose a file up to 50 MB."}, status_code=413)
        if slots.locked():
            return JSONResponse({"detail": "Server busy. Retry shortly."}, status_code=429)
        async with slots:
            response = await call_next(request)
    else:
        response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


if os.getenv("FRONTEND_ORIGIN"):
    app.add_middleware(CORSMiddleware, allow_origins=[os.environ["FRONTEND_ORIGIN"]],
                       allow_methods=["GET","POST"], allow_headers=["Content-Type"])
@app.get("/api/health")
def hosted_health():
    info = health()
    if os.getenv("ECHONET_LOW_MEMORY"):
        info.update(segmentation_device="cpu", segmentation_model="LVNet-112",
                    runtime="r3d-float32-compiled" if PREFIX_PATH.is_file() else "r3d-float32-tiled",
                    features_active=["R3D-18 LVEF", "32-frame preview", "32-frame LV segmentation", "LV-masked Grad-CAM"])
    return info


@app.post("/api/study")
def upload_study(file: UploadFile = File(...)):
    # For larger videos keep only the sampled frames after leaving the temporary
    # directory. No video identifier, persistent upload or second POST is needed.
    from inference import load_media_frames, frame_to_base64_jpeg, _inference_lock, _analyze
    metadata = {}
    with staged(file) as path:
        metadata["native_preview"] = path.suffix in {".mp4", ".webm", ".mov"}
        try:
            decoded = load_media_frames(str(path), metadata)
        except Exception as exc:
            raise HTTPException(422, "Cannot decode this video.") from exc
    frames, count, _ = decoded
    if count < 32:
        raise HTTPException(422, "At least 32 frames required.")
    def stream():
        yield json.dumps(dict(metadata, bytes=file.size, count=count, model=True, size=112,
                              still=False, eligible=True, required=32,
                              frames=[frame_to_base64_jpeg(f) for f in frames])) + "\n"
        with _inference_lock:
            result = _analyze(None, "", False, decoded=decoded)
        yield json.dumps(result, separators=(",", ":")) + "\n"
    return StreamingResponse(stream(), media_type="application/x-ndjson")


app.post("/api/preview")(preview_upload)
app.post("/api/predict")(predict)


# Only these noncommercial CAMUS derivatives are included in the public image.
# The local Stanford dataset and arbitrary filesystem paths are never served.
REFERENCES = {"CAMUS0082.avi": 54, "CAMUS0134.avi": 44, "CAMUS0326.avi": 28}


def reference_path(filename: str):
    if filename not in REFERENCES:
        raise HTTPException(404, "Unknown reference study.")
    return Path(__file__).resolve().parent / "references" / filename


def prepare_reference_features():
    """Run only when building the Docker image, after copying weights and clips."""
    import numpy as np
    from inference import get_model, load_media_frames
    model, _ = get_model()
    model.reference_dir.mkdir(exist_ok=True)
    for filename in REFERENCES:
        frames, _, _ = load_media_frames(str(reference_path(filename)))
        video = np.array([cv2.cvtColor(f, cv2.COLOR_BGR2RGB) for f in frames],
                         dtype=np.float32) / 255.0
        score, cam = model._forward(video)
        np.savez(model.reference_key(video), score=score, cam=cam,
                 embedding=model.embeddings["embedding"])


@app.get("/api/samples")
def samples():
    return {"samples": list(REFERENCES)}


@app.get("/api/preview")
def reference_preview(filename: str):
    return preview(reference_path(filename))


@app.post("/api/predict_sample")
def reference_prediction(filename: str):
    path = reference_path(filename)
    result = process_echocardiogram(str(path), original_filename=filename)
    # Attach the published EF only after inference. Never look up uploads by name.
    ef = REFERENCES[filename]
    result.update(filename=filename, actual_ef=ef,
                  absolute_error=round(abs(result["predicted_ef"] - ef), 2),
                  reference_source="CAMUS 4CH half sequence, Leclerc et al. (2019)")
    return result


public = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if public.is_dir():
    app.mount("/", StaticFiles(directory=public, html=True), name="site")
