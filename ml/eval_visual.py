import argparse
import io
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image, ImageEnhance

import visual
from vision import to_rgb

ART = Path(__file__).parent / "artifacts"
DATA = Path(__file__).resolve().parents[1] / "data"
IMGDIR = Path(r"C:\smartstore-data\images")


def p_identity(im, rng):
    return im


def p_crop(im, rng):
    w, h = im.size
    s = rng.uniform(0.6, 0.85)
    cw, ch = int(w * s), int(h * s)
    x, y = int(rng.integers(0, w - cw + 1)), int(rng.integers(0, h - ch + 1))
    return im.crop((x, y, x + cw, y + ch))


def p_jpeg(im, rng):
    small = im.resize((max(1, im.width // 2), max(1, im.height // 2)))
    b = io.BytesIO()
    small.save(b, "JPEG", quality=30)
    return Image.open(io.BytesIO(b.getvalue())).convert("RGB")


def p_light(im, rng):
    im = ImageEnhance.Brightness(im).enhance(rng.uniform(0.6, 1.4))
    return ImageEnhance.Contrast(im).enhance(rng.uniform(0.8, 1.25))


def p_flip(im, rng):
    return im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)


def p_background(im, rng):
    w, h = im.size
    s = rng.uniform(0.5, 0.7)
    small = im.resize((int(w * s), int(h * s)))
    bg = Image.new("RGB", (w, h), tuple(int(x) for x in rng.integers(30, 226, 3)))
    bg.paste(small, (int(rng.integers(0, w - small.width + 1)), int(rng.integers(0, h - small.height + 1))))
    return bg


def p_combined(im, rng):
    return p_background(p_light(p_jpeg(p_crop(im, rng), rng), rng), rng)


PERTURB = {
    "identity (same photo)": p_identity,
    "crop 60-85%": p_crop,
    "jpeg q30, half size": p_jpeg,
    "brightness/contrast": p_light,
    "mirror": p_flip,
    "on a coloured background": p_background,
    "all combined": p_combined,
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=400)
    n = ap.parse_args().n

    items = json.loads((ART / "items.json").read_text())
    vecs = np.load(ART / "image_vectors.npy")
    has = np.load(ART / "image_has.npy")
    attrs = (pd.read_csv(DATA / "attributes.csv", dtype={"externalId": str}).set_index("externalId")
             .reindex(items).productType.fillna("Unknown").to_numpy(dtype=object))
    session, prep = visual.load_session()
    if session is None:
        raise SystemExit("ONNX model not found: run python export_onnx.py")

    rng = np.random.default_rng(0)
    pool = np.where(has & (attrs != "Unknown"))[0]
    pick = rng.choice(pool, size=min(n, len(pool)), replace=False)
    print(f"{len(pick)} catalog products used as queries | {int(has.sum()):,} searchable photos\n")
    print(f"{'query variant':26s} {'top-1 = original':>17s} {'original in top-10':>19s} {'type match @5':>14s} {'ms/query (mean, p95)':>22s}")
    for name, fn in PERTURB.items():
        top1 = top10 = 0
        ty, ms = [], []
        for i in pick:
            q = to_rgb(fn(Image.open(IMGDIR / f"{str(items[i]).zfill(10)}.jpg").convert("RGB"), rng))
            t0 = time.perf_counter()
            v = visual.embed(session, prep, q)
            scores = vecs @ v
            scores[~has] = -np.inf
            order = np.argsort(-scores)[:11]
            ms.append((time.perf_counter() - t0) * 1000)
            top1 += int(order[0] == i)
            top10 += int(i in order[:10])
            others = [j for j in order if j != i][:5]
            ty.append(np.mean([attrs[j] == attrs[i] for j in others]))
        print(f"{name:26s} {top1 / len(pick):>17.1%} {top10 / len(pick):>19.1%} {np.mean(ty):>14.1%} {np.mean(ms):>10.0f} {np.percentile(ms, 95):>9.0f}")
    print("\n'type match @5' excludes the original item. For the identity row it should be close to the")
    print("68% measured in Phase 5B. These are synthetic distortions of studio photos, not real user photos.")


if __name__ == "__main__":
    main()
