import argparse
import threading
import time
import zipfile
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pandas as pd
from tqdm import tqdm
from kaggle.api.kaggle_api_extended import KaggleApi

COMP = "h-and-m-personalized-fashion-recommendations"
RAW = Path(r"C:\smartstore-data\images_raw")
DATA = Path(__file__).resolve().parents[1] / "data"
RAW.mkdir(parents=True, exist_ok=True)
local = threading.local()
DELAY = 1.0  # polite pause between requests


def get_api():
    if not hasattr(local, "api"):
        a = KaggleApi()
        a.authenticate()
        local.api = a
    return local.api


def fetch(ext_id):
    s = str(ext_id).zfill(10)
    out = RAW / f"{s}.jpg"
    if out.exists() and out.stat().st_size > 0:
        return s, "cached", None
    remote = f"images/{s[:3]}/{s}.jpg"
    tmp = RAW / "_tmp" / s
    tmp.mkdir(parents=True, exist_ok=True)
    err = None
    for attempt in range(3):
        try:
            get_api().competition_download_file(COMP, remote, path=str(tmp), force=True, quiet=True)
            for z in list(tmp.rglob("*.zip")):
                with zipfile.ZipFile(z) as zf:
                    zf.extractall(tmp)
                z.unlink()
            found = [f for f in tmp.rglob("*.jpg") if f.stat().st_size > 0]
            if found:
                found[0].replace(out)
                time.sleep(DELAY)
                return s, "ok", None
            err = "file not found after download"
        except Exception as e:
            err = f"{type(e).__name__}: {str(e)[:150]}"
            if "404" in err:
                break
        time.sleep(60 if "429" in (err or "") else 2 * (attempt + 1))
    return s, "failed", err


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--limit", type=int, default=0, help="only try the first N products (for testing)")
    p.add_argument("--top", type=int, default=0, help="only the N most purchased products")
    p.add_argument("--workers", type=int, default=1)
    args = p.parse_args()

    ids = pd.read_csv(DATA / "products.csv", dtype={"externalId": str}).externalId.tolist()
    if args.top:
        inter = pd.read_csv(DATA / "interactions.csv", dtype={"externalId": str})
        ids = inter.externalId.value_counts().index.tolist()[:args.top]
    if args.limit:
        ids = ids[:args.limit]
    print(f"{len(ids):,} products | workers {args.workers} | saving to {RAW}")

    results = []
    with ThreadPoolExecutor(args.workers) as ex:
        for r in tqdm(ex.map(fetch, ids), total=len(ids)):
            results.append(r)

    c = Counter(r[1] for r in results)
    print(f"\ncached {c['cached']:,} | downloaded {c['ok']:,} | failed {c['failed']:,}")
    errs = Counter(r[2] for r in results if r[1] == "failed")
    for msg, n in errs.most_common(3):
        print(f"  {n}x {msg}")
    missing = [r[0] for r in results if r[1] == "failed"]
    (RAW.parent / "missing_images.txt").write_text("\n".join(missing))
    print(f"total images on disk: {len(list(RAW.glob('*.jpg'))):,}")


if __name__ == "__main__":
    main()
