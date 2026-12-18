import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
prods = pd.read_csv(ROOT / "data" / "products.csv", dtype={"externalId": str}).drop_duplicates("externalId").set_index("externalId")
look = json.loads((Path(__file__).parent / "artifacts" / "look.json").read_text())
names, cat = look["categories"], look["cat"]
items = json.loads((Path(__file__).parent / "artifacts" / "items.json").read_text())
idx = {x: i for i, x in enumerate(items)}
shown = 0
for ext, rows in look["neighbors"].items():
    if sum(r[1] for r in rows) >= 4 and names[cat[idx[ext]]] == "Garment Upper body":
        print("\nANCHOR:", prods.title.get(ext), "[" + prods.category.get(ext, "?") + "]")
        for other, flag in rows[:5]:
            print("   ", "bought together" if flag else "popular        ", "|", prods.title.get(other), "[" + prods.category.get(other, "?") + "]")
        shown += 1
        if shown == 3:
            break
