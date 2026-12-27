FROM python:3.12-slim
WORKDIR /srv/backend
ENV OPENBLAS_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 ECHONET_LOW_MEMORY=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 ONEDNN_PRIMITIVE_CACHE_CAPACITY=0 MALLOC_ARENA_MAX=2
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir torch==2.11.0+cpu torchvision==0.26.0+cpu --index-url https://download.pytorch.org/whl/cpu && pip install --no-cache-dir -r requirements.txt
COPY model/final_ef_model.pt model/faiss_reference.index model/reference_metadata.json ./model/
COPY prepare_assets.py .
COPY hosted_r3d.py ./
RUN python prepare_assets.py && python hosted_r3d.py
COPY model/hosted_lv.onnx ./model/
COPY hosted_lv.py lv_geometry.py app.py hosted.py inference.py lv_mask.py ./
RUN python -c "import hosted_lv, numpy as np; hosted_lv.segment([np.eye(112, dtype=np.uint8)[:,:,None].repeat(3,2)])"
RUN useradd --create-home --uid 10001 --user-group echonet && mkdir uploads && chown echonet:echonet uploads
COPY references/ ./references/
RUN python -c "from hosted import prepare_reference_features; prepare_reference_features()"
# Keep reference outputs reproducible. Compile the same FP32 weights for new uploads.
RUN pip install --no-cache-dir openvino==2025.3.0
COPY hosted_prefix.py ./
RUN python hosted_prefix.py && python -c "from hosted_prefix import check_export; check_export()"
COPY public_worker.py ./
ENV ECHONET_PUBLIC_WORKER=1
ENV HOME=/home/echonet USER=echonet
USER echonet
EXPOSE 10000
CMD ["sh","-c","exec python -m uvicorn hosted:app --host 0.0.0.0 --port ${PORT:-10000} --no-access-log"]
