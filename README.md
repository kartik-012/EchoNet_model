# EchoNet-AI

EchoNet-AI is a local research application for exploring left ventricular ejection fraction (LVEF) estimates from echocardiogram videos. The React interface and FastAPI inference server run together. The report includes a 32-frame viewer, Grad-CAM with an estimated LV outline, study comparison, Patient View and a PDF export.

This is a research prototype. Estimates, visualizations and illustrative measurements are not validated for diagnosis or treatment.

## Run locally

Install these tools before cloning:

- [Git](https://git-scm.com/) and [Git LFS](https://git-lfs.com/) for the model weights and 3D assets.
- [Node.js](https://nodejs.org/) 22 or 24 with npm.
- [64-bit Python](https://www.python.org/downloads/) 3.12 with pip and venv. On Linux, install the matching Python venv package if your distribution packages it separately.

Run these commands once in PowerShell, Command Prompt, macOS Terminal or a Linux shell:

```sh
git lfs install
git clone https://github.com/kartik-012/EchoNet_model.git
cd EchoNet_model
npm start
```

**Already cloned?** From the project root, run just:

```sh
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) or the URL Vite prints if that port is busy. Keep the terminal open. Press **Ctrl+C** to stop the services started by this command.

The first run needs internet access. Allow several minutes and several GB of free space for the model files, PyTorch and other packages. The launcher installs the locked frontend dependencies in `frontend/node_modules`, creates `backend/.venv` when starting its own API, installs the Python requirements and checks the four Git LFS assets. It waits for the API before serving the UI. Later starts reuse the environment while the dependency manifests are unchanged. No separate root-level npm install or Python activation is required.

The API listens on the loopback interface. Vite proxies `/api` to it. An existing healthy EchoNet API on the selected port is reused and left running when you exit.

- [API health](http://127.0.0.1:8000/api/health) reports the selected device and checkpoint availability.
- [Interactive API documentation](http://127.0.0.1:8000/docs) lists the routes.
- CPU inference is supported. For NVIDIA acceleration, install a compatible CUDA build of the specified torch and torchvision versions in `backend/.venv` using [PyTorch's installer](https://pytorch.org/get-started/locally/). The health endpoint lists the EF device under `device` and the preferred contour device under `segmentation_device`. On cards with up to 4 GB of VRAM, EF and Grad-CAM stay on the CPU while the GPU runs the full-resolution contour model in float32. If GPU memory runs out, the contour calculation retries on the CPU.

The local API keeps the most recent eligible preview's 32 decoded frames in memory for up to three minutes. A matching prediction consumes those frames once. The file contents and extension must match exactly. Other requests decode normally. Each prediction runs the models again.

## Try a study

Choose **Analyze Echocardiogram** and upload a de-identified apical four-chamber AVI or MP4 up to 50 MB. Inspect the preview, then select **Run AI inference**. An uploaded study works without a dataset folder. The overview telemetry is a simulation. The report uses the backend estimate and labels reference measurements separately.

### Optional reference videos

The Stanford EchoNet-Dynamic videos and labels are **not included** in GitHub. The reference case buttons and dataset browser require the corresponding files from an [authorized EchoNet-Dynamic download](https://echonet.github.io/dynamic/). Keep the original filenames and place them under the repository root:

```text
videos/EchoNet-Dynamic/
  FileList.csv
  Videos/
    0X58FDB3BA0B623121.avi
    0X54DB8759A3F32BB7.avi
    0X75AF130134AADF00.avi
```

Restart after adding the files. The dataset directory and temporary uploads are ignored by Git. Do not commit patient data or exported reports.

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| Model files are tiny text pointers or the heart is missing | Run `git lfs install` and `git lfs pull` from the root. Run `git lfs ls-files` to check the four assets. |
| Python is missing or the wrong version runs | Set `ECHONET_PYTHON` to the full path of a 64-bit Python 3.12 executable before the first start. On Windows PowerShell use `$env:ECHONET_PYTHON = 'C:\path\to\python.exe'`. If the interpreter moved, rename the old `backend/.venv` and start again. |
| Port 8000 is occupied by another service | Set `$env:ECHONET_API_PORT = '8001'` in PowerShell or run `ECHONET_API_PORT=8001 npm start` on macOS/Linux. Use the selected port for health and docs. |
| Installation was interrupted | Restore network access and rerun `npm start`. For a damaged installation, rename the affected `frontend/node_modules` or `backend/.venv` first. |
| PowerShell blocks npm.ps1 | Run `npm.cmd start` in the repository root. |
| A reference case is unavailable | Upload a local study or install the optional dataset above. |

## Development

After setup, run `npm --prefix frontend run build` for a production frontend build. To debug services separately, run the following in two terminals from the repository root:

```sh
# Windows
backend\.venv\Scripts\python.exe -m uvicorn app:app --app-dir backend --host 127.0.0.1 --port 8000
# macOS/Linux
backend/.venv/bin/python -m uvicorn app:app --app-dir backend --host 127.0.0.1 --port 8000
```

```sh
npm --prefix frontend run dev
```

## Citation and acknowledgments
Built upon the **Stanford Medicine EchoNet-Dynamic** dataset:
```bibtex
@article{ouyang2020video,
  title={Video-based AI for beat-to-beat assessment of cardiac function},
  author={Ouyang, David and He, Bryan and Ghorbani, Amirata and Yuan, Neal and Ebinger, Joseph and Langlotz, Curtis P and Heidenreich, Paul A and Harrington, Robert A and Liang, David H and Zou, James Y},
  journal={Nature},
  volume={580},
  number={7802},
  pages={252--256},
  year={2020},
  publisher={Nature Publishing Group}
}
```

### Public demo processing

Use only de-identified research videos. Selecting a supported video starts AI processing during preview. The production site uploads videos up to 4 MiB directly to the project's Vercel function in Mumbai. It streams the decoded preview first, then the full report. Larger files are compressed losslessly in the browser if possible. Files still over 4 MiB go through Render, which forwards losslessly compressed pixels from all 32 samples to Vercel. The browser associates each stream with its original File object. Run AI Inference displays that file's result.

If streaming fails, the original Render preview and prediction routes remain available. On those routes a single in-memory result can be reused once within 60 seconds if all sampled pixels match. Render can run inference itself if the worker fails. The displayed backend duration excludes network time and browser rendering. Large files, cold starts, competing requests and a slow connection can extend the wait.

Only the hosted service configured with the production frontend origin enables forwarding by default. Set ECHONET_PUBLIC_WORKER=0 to disable forwarding when running your own Docker service. The local Python launcher leaves it off. After model updates regenerate the Vercel package with python backend/package_compute.py, update the pinned checkpoint source and digest in the Vercel build and worker, and verify comparisons before deployment.
