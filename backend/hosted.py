"""Public demo entry point. Only the built UI and upload endpoints are public."""
import asyncio
import os
from pathlib import Path

os.environ.setdefault("OPENCV_IO_MAX_IMAGE_PIXELS", "16777216")
os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "protocol_whitelist;file|format_whitelist;avi,mov,matroska"
os.environ["ECHONET_PUBLIC"] = "1"

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

from app import MAX_BYTES, health, lifespan, predict, preview_upload

app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
slots = asyncio.Semaphore(2)


@app.middleware("http")
async def guard(request: Request, call_next):
    if request.method == "POST":
        length = request.headers.get("content-length", "")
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
        info.update(segmentation_device="cpu", segmentation_model="LVNet-112", runtime="r3d-float32-tiled",
                    features_active=["R3D-18 LVEF", "32-frame preview", "32-frame LV segmentation", "LV-masked Grad-CAM"])
    return info


app.post("/api/preview")(preview_upload)
app.post("/api/predict")(predict)


@app.get("/api/samples")
def samples():
    return {"samples": []}


public = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if public.is_dir():
    app.mount("/", StaticFiles(directory=public, html=True), name="site")
