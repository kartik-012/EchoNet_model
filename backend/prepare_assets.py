"""Resolve Git LFS pointers in build environments without LFS checkout."""
import hashlib
import os
import shutil
import urllib.request
from pathlib import Path

base = "https://media.githubusercontent.com/media/kartik-012/EchoNet_model/14b47d03c0b3be2778c2540f15f0c383ab8e7693/backend/model/"
models = {
    "final_ef_model.pt": "e8d2a61dad8aed5e119e0c144e539751d887dd6d10c124f024090a5f8a86f84c",
    "nnunet_checkpoint_best.pth": "c9e3c65e5a827e932b5fcc21ce5e753f8ae388fbfc92b77e35ea92451a8119f0",
}
if os.getenv("ECHONET_LOW_MEMORY"):
    models.pop("nnunet_checkpoint_best.pth")
for name, digest in models.items():
    path = Path(__file__).parent / "model" / name
    if path.stat().st_size < 1024:
        tmp = path.with_suffix(".download")
        with urllib.request.urlopen(base + name, timeout=300) as source, tmp.open("wb") as dest:
            shutil.copyfileobj(source, dest)
        tmp.replace(path)
    with path.open("rb") as weights:
        if hashlib.file_digest(weights, "sha256").hexdigest() != digest:
            raise RuntimeError("Invalid model file: " + name)
