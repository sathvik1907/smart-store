import json
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import torchvision.models as models
from PIL import Image
from tqdm import tqdm

ROOT = Path(__file__).resolve().parents[1]
IMG = Path(r"C:\smartstore-data\images")
OUT = Path(__file__).parent / "artifacts"
OUT.mkdir(exist_ok=True)

items = json.loads((OUT / "items.json").read_text())  # same order as the text model
n = len(items)

weights = models.ResNet50_Weights.DEFAULT
net = models.resnet50(weights=weights)
net.fc = torch.nn.Identity()
net.eval()
prep = weights.transforms()

vecs = np.zeros((n, 2048), dtype="float32")
has = np.zeros(n, dtype=bool)
paths = [IMG / f"{str(x).zfill(10)}.jpg" for x in items]

B = 32
with torch.no_grad():
    for s in tqdm(range(0, n, B)):
        idx = [i for i in range(s, min(s + B, n)) if paths[i].exists()]
        if not idx:
            continue
        x = torch.stack([prep(Image.open(paths[i]).convert("RGB")) for i in idx])
        vecs[idx] = net(x).numpy()
        has[idx] = True

norms = np.linalg.norm(vecs, axis=1, keepdims=True)
vecs = vecs / np.maximum(norms, 1e-12)
np.save(OUT / "image_vectors.npy", vecs)
np.save(OUT / "image_has.npy", has)
print(f"embedded {has.sum():,} of {n:,} items -> {OUT}")
