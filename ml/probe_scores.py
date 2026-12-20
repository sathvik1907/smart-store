import json
from pathlib import Path

import numpy as np
from PIL import Image

import visual
from eval_visual import p_combined
from vision import to_rgb

ART = Path(__file__).parent / "artifacts"
IMGDIR = Path(r"C:\smartstore-data\images")
PROBE = Path(r"C:\smartstore-data\probe")

items = json.loads((ART / "items.json").read_text())
vecs = np.load(ART / "image_vectors.npy")
has = np.load(ART / "image_has.npy")
session, prep = visual.load_session()


def ranked(im, skip=None):
    v = visual.embed(session, prep, to_rgb(im))
    s = vecs @ v
    s[~has] = -np.inf
    if skip is not None:
        s[skip] = -np.inf
    o = np.argsort(-s)[:5]
    return s[o]


rng = np.random.default_rng(1)
pick = rng.choice(np.where(has)[0], size=200, replace=False)
load = lambda i: Image.open(IMGDIR / f"{str(items[i]).zfill(10)}.jpg").convert("RGB")
pct = lambda a: " / ".join(f"{np.percentile(a, p):.3f}" for p in (10, 50, 90))

print("score of the best match, 10th / 50th / 90th percentile")
print("  catalog photo, best OTHER item (similar items exist):", pct([ranked(load(i), skip=i)[0] for i in pick]))
print("  catalog photo, harsh distortion, top-1              :", pct([ranked(p_combined(load(i), rng))[0] for i in pick]))
print()
print(f"{'probe file':34s} {'top-1':>7s} {'top-5 mean':>11s}")
for f in sorted(PROBE.iterdir()):
    try:
        s = ranked(Image.open(f))
        print(f"{f.name[:34]:34s} {s[0]:7.3f} {s.mean():11.3f}")
    except Exception as e:
        print(f"{f.name[:34]:34s} could not read ({type(e).__name__})")
