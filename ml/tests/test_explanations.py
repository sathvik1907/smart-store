import numpy as np
import pytest
from pathlib import Path

ART = Path(__file__).resolve().parents[1] / "artifacts"
NEEDED = ["item_vectors.npy", "hist_embeddings.npy", "items.json", "popular.json",
          "meta.json", "image_vectors.npy", "image_has.npy"]

pytestmark = pytest.mark.skipif(
    not all((ART / n).exists() for n in NEEDED), reason="model artifacts missing"
)

HISTORY_IDX = [10, 11, 12, 13, 14]


@pytest.fixture(scope="module")
def svc():
    from fastapi.testclient import TestClient
    import service
    return TestClient(service.app), service


def _rec(svc, k=8):
    c, s = svc
    hist = [s.ITEMS[i] for i in HISTORY_IDX]
    return hist, c.post("/recommend", json={"history": hist, "k": k}).json()


def test_reasons_align_with_items(svc):
    _, body = _rec(svc)
    assert [r["item"] for r in body["reasons"]] == body["items"]


def test_because_item_comes_from_the_history(svc):
    hist, body = _rec(svc)
    for r in body["reasons"]:
        assert r["type"] in ("because", "history")
        if r["type"] == "because":
            assert r["because"] in hist
            assert r["because"] != r["item"]


def test_because_item_is_the_largest_contributor(svc):
    _, s = svc
    hist, body = _rec(svc)
    for r in body["reasons"]:
        if r["type"] != "because":
            continue
        i = s.IDX[r["item"]]
        others = [h for h in hist if h != r["item"]]
        contrib = [float(s.IV[i] @ s.HV[s.IDX[h] + 1]) for h in others]
        assert r["because"] == others[int(np.argmax(contrib))]


def test_contributions_add_up_to_the_score(svc):
    _, s = svc
    ids = np.array(HISTORY_IDX)
    mean = s.HV[ids + 1].mean(axis=0)
    v = mean / np.linalg.norm(mean)
    for i in (200, 1500, 4000):
        direct = float(s.IV[i] @ v)
        summed = sum(float(s.IV[i] @ s.HV[j + 1]) for j in ids) / (len(ids) * float(np.linalg.norm(mean)))
        assert direct == pytest.approx(summed, rel=1e-4, abs=1e-6)


def test_cold_start_reasons_are_popular(svc):
    c, _ = svc
    body = c.post("/recommend", json={"history": [], "k": 5}).json()
    assert body["source"] == "popular"
    assert [r["type"] for r in body["reasons"]] == ["popular"] * 5
