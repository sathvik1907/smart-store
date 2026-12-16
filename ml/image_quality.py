from pathlib import Path
import json
import numpy as np
import pandas as pd

ART = Path(__file__).parent / "artifacts"
DATA = Path(__file__).resolve().parents[1] / "data"
items = json.loads((ART / "items.json").read_text())
vecs = np.load(ART / "image_vectors.npy")
has = np.load(ART / "image_has.npy")

arts = pd.read_csv(DATA / "articles.csv.zip", dtype={"article_id": str})
arts["externalId"] = arts.article_id.str.lstrip("0")
t = arts.drop_duplicates("externalId").set_index("externalId")
t = t.reindex([str(x) for x in items])

ok = np.where(has)[0]
V = vecs[ok]
S = V @ V.T
np.fill_diagonal(S, -1)
nn = np.argsort(-S, axis=1)[:, :5]

for col in ["product_type_name", "product_group_name", "colour_group_name"]:
    lab = t[col].fillna("?").astype(str).to_numpy(dtype=object)
    L = lab[ok]
    hit = (L[nn] == L[:, None]).mean()
    p = pd.Series(L).value_counts(normalize=True)
    chance = float((p ** 2).sum())
    print(f"{col:20s} top-5 neighbours match: {hit:.1%} | chance level: {chance:.1%}")
