"""Refresh the self-contained Vercel package from the Render implementation."""
from pathlib import Path
import json
import shutil
import zipfile
import torch

root = Path(__file__).resolve().parent
target = root.parent / 'frontend' / 'compute_runtime'
checkpoint = root / 'model/final_ef_model.pt'
manifest = {}
with zipfile.ZipFile(checkpoint) as z:
    prefix = z.namelist()[0].split('/')[0]
    for i, (name, tensor) in enumerate(torch.load(checkpoint, weights_only=True, map_location="cpu").items()):
        if name.endswith('num_batches_tracked'):
            continue
        entry = f"{prefix}/data/{i}"
        assert z.read(entry) == tensor.numpy().tobytes()
        manifest[name] = [entry, list(tensor.shape)]
(target / 'weights.json').write_text(json.dumps(manifest,indent=2))
for file in ['hosted_r3d.py','hosted_prefix.py','hosted_lv.py','lv_geometry.py','model/hosted_lv.onnx',
             'inference.py','model/faiss_reference.index','model/reference_metadata.json']:
    shutil.copyfile(root / file,target / file)
