import json
from functools import lru_cache
from pathlib import Path

import numpy as np
from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel, Field

ART = Path(__file__).parent / "artifacts"
META = json.loads((ART / "meta.json").read_text())
ITEMS = json.loads((ART / "items.json").read_text())
IDX = {x: i for i, x in enumerate(ITEMS)}
IV = np.load(ART / "item_vectors.npy")        # (n_items, dim), normalised
HV = np.load(ART / "hist_embeddings.npy")     # (n_items + 1, dim), row 0 = padding
POP = json.loads((ART / "popular.json").read_text())
IMG = np.load(ART / "image_vectors.npy")      # (n_items, 2048), normalised
HAS = np.load(ART / "image_has.npy")          # which items have a photo
MAXLEN = META["maxlen"]

assert IV.shape[0] == len(ITEMS) == IMG.shape[0] and HV.shape[0] == len(ITEMS) + 1

app = FastAPI(title="SmartStore recommender")


class RecRequest(BaseModel):
    history: list[str] = Field(default_factory=list)   # externalIds, oldest first
    exclude: list[str] = Field(default_factory=list)   # externalIds never to return
    k: int = Field(12, ge=1, le=50)


def top_k(scores, k, banned):
    scores = scores.astype("float64").copy()
    for b in banned:
        scores[b] = -np.inf
    k = min(k, len(scores))
    part = np.argpartition(-scores, k - 1)[:k]
    order = part[np.argsort(-scores[part])]
    return [int(i) for i in order if np.isfinite(scores[i])]


def explain(out, ids):
    """Exact explanation. score(i) = IV[i] . normalise(mean(HV[history])) is a sum over history
    items, so each history item has a measurable contribution IV[i] . HV[item]."""
    contrib = IV[out] @ HV[np.array(ids) + 1].T            # (n_recs, n_history)
    reasons = []
    for row, i in enumerate(out):
        c = contrib[row].astype("float64").copy()
        for j, h in enumerate(ids):
            if h == i:                                      # an item cannot explain itself
                c[j] = -np.inf
        if np.isfinite(c).any():
            reasons.append({"item": ITEMS[i], "type": "because", "because": ITEMS[ids[int(np.argmax(c))]]})
        else:
            reasons.append({"item": ITEMS[i], "type": "history"})
    return reasons


@app.get("/health")
def health():
    return {"ok": True, "items": len(ITEMS), "images": int(HAS.sum()),
            "trained_through": META["trained_through"]}


@app.post("/recommend")
def recommend(req: RecRequest):
    banned = {IDX[e] for e in req.exclude if e in IDX}
    ids = [IDX[h] for h in req.history if h in IDX][-MAXLEN:]
    if not ids:  # cold start: recent popularity
        out = [i for i in POP if i not in banned][:req.k]
        return {"items": [ITEMS[i] for i in out], "source": "popular",
                "reasons": [{"item": ITEMS[i], "type": "popular"} for i in out]}
    v = HV[np.array(ids) + 1].mean(axis=0)
    v = v / max(float(np.linalg.norm(v)), 1e-12)
    out = top_k(IV @ v, req.k, banned)
    return {"items": [ITEMS[i] for i in out], "source": "model", "reasons": explain(out, ids)}


@lru_cache(maxsize=20000)
def _similar(ext_id: str, k: int, mode: str):
    i = IDX[ext_id]
    used = "image" if (mode == "image" and HAS[i]) else "behavior"
    if used == "image":
        scores = IMG @ IMG[i]
        scores[~HAS] = -np.inf          # only compare with items that have a photo
    else:
        scores = IV @ IV[i]
    out = top_k(scores, k, {i})
    return tuple(ITEMS[j] for j in out), used


@app.get("/similar/{ext_id}")
def similar(ext_id: str, k: int = Query(12, ge=1, le=50),
            mode: str = Query("image", pattern="^(image|behavior)$")):
    if ext_id not in IDX:
        raise HTTPException(status_code=404, detail="unknown item")
    items, used = _similar(ext_id, k, mode)
    return {"items": list(items), "source": used}


# ---------- Complete the Look ----------
LOOK_PATH = ART / "look.json"
LOOK = json.loads(LOOK_PATH.read_text()) if LOOK_PATH.exists() else None


@app.get("/look/{ext_id}")
def look(ext_id: str, k: int = Query(6, ge=1, le=12)):
    if ext_id not in IDX:
        raise HTTPException(status_code=404, detail="unknown item")
    if LOOK is None:
        raise HTTPException(status_code=503, detail="look artifact missing")
    rows = LOOK["neighbors"].get(ext_id, [])[:k]
    return {"items": [r[0] for r in rows], "sources": ["basket" if r[1] else "popular" for r in rows]}


# ---------- Visual search by upload ----------
from visual import make_router  # noqa: E402

app.include_router(make_router(IMG, HAS, ITEMS, top_k))
