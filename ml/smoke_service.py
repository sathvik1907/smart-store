import json
import urllib.error
import urllib.request
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
items = json.loads((Path(__file__).parent / "artifacts" / "items.json").read_text())
prods = pd.read_csv(ROOT / "data" / "products.csv", dtype={"externalId": str}).drop_duplicates("externalId").set_index("externalId")
title = lambda x: f"{prods.title.get(x, '?')} [{prods.category.get(x, '?')}]"


def call(path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request("http://localhost:8000" + path, data=data,
                                 headers={"Content-Type": "application/json"},
                                 method="POST" if body is not None else "GET")
    with urllib.request.urlopen(req) as r:
        return json.load(r)


def show(label, res):
    print(f"\n{label}  (source: {res['source']})")
    for x in res["items"][:5]:
        print("   ", title(x))


print("health:", call("/health"))
seed = next(x for x in items if "dress" in str(prods.title.get(x, "")).lower())
print("\nSEED:", title(seed))
show("similar (image)", call(f"/similar/{seed}?k=5"))
show("similar (behavior)", call(f"/similar/{seed}?k=5&mode=behavior"))
show("recommend for a user who bought the seed", call("/recommend", {"history": [seed], "k": 5}))
show("recommend with empty history (new user)", call("/recommend", {"history": [], "k": 5}))
show("recommend with unknown ids only", call("/recommend", {"history": ["999"], "k": 5}))
try:
    call("/similar/999")
except urllib.error.HTTPError as e:
    print("\nunknown item ->", e.code, "(expected 404)")
