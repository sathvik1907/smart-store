import numpy as np
import pytest
from pathlib import Path

ART = Path(__file__).resolve().parents[1] / "artifacts"
NEEDED = ["item_vectors.npy", "hist_embeddings.npy", "items.json", "popular.json",
          "meta.json", "image_vectors.npy", "image_has.npy"]

pytestmark = pytest.mark.skipif(
    not all((ART / n).exists() for n in NEEDED), reason="model artifacts missing"
)


@pytest.fixture(scope="module")
def svc():
    from fastapi.testclient import TestClient
    import service
    return TestClient(service.app), service


def test_artifacts_are_consistent(svc):
    _, s = svc
    assert s.IV.shape[0] == len(s.ITEMS) == s.IMG.shape[0]
    assert s.HV.shape[0] == len(s.ITEMS) + 1
    assert np.allclose(np.linalg.norm(s.IV, axis=1), 1.0, atol=1e-3)
    assert np.allclose(s.HV[0], 0.0)  # padding row
    assert all(0 <= i < len(s.ITEMS) for i in s.POP)


def test_health(svc):
    c, s = svc
    r = c.get("/health")
    assert r.status_code == 200
    assert r.json()["items"] == len(s.ITEMS)


def test_empty_history_returns_popular(svc):
    c, _ = svc
    r = c.post("/recommend", json={"history": [], "k": 5})
    assert r.status_code == 200
    assert r.json()["source"] == "popular" and len(r.json()["items"]) == 5


def test_unknown_history_returns_popular(svc):
    c, _ = svc
    r = c.post("/recommend", json={"history": ["not-an-item"], "k": 5})
    assert r.json()["source"] == "popular"


def test_history_uses_model_and_returns_k(svc):
    c, s = svc
    r = c.post("/recommend", json={"history": [s.ITEMS[0], s.ITEMS[1]], "k": 7})
    body = r.json()
    assert body["source"] == "model" and len(body["items"]) == 7
    assert len(set(body["items"])) == 7  # no duplicates


def test_exclude_is_respected(svc):
    c, s = svc
    first = c.post("/recommend", json={"history": [s.ITEMS[0]], "k": 10}).json()["items"]
    second = c.post("/recommend", json={"history": [s.ITEMS[0]], "k": 10, "exclude": first}).json()["items"]
    assert not set(first) & set(second)


def test_long_history_is_accepted(svc):
    c, s = svc
    r = c.post("/recommend", json={"history": s.ITEMS[:200], "k": 5})
    assert r.status_code == 200


@pytest.mark.parametrize("k", [0, 51])
def test_k_bounds_rejected(svc, k):
    c, _ = svc
    assert c.post("/recommend", json={"history": [], "k": k}).status_code == 422


@pytest.mark.parametrize("mode", ["image", "behavior"])
def test_similar_excludes_self_and_respects_k(svc, mode):
    c, s = svc
    seed = s.ITEMS[int(np.argmax(s.HAS))]  # first item that has a photo
    body = c.get(f"/similar/{seed}", params={"k": 6, "mode": mode}).json()
    assert len(body["items"]) == 6
    assert seed not in body["items"]


def test_similar_image_only_returns_items_with_photos(svc):
    c, s = svc
    seed = s.ITEMS[int(np.argmax(s.HAS))]
    body = c.get(f"/similar/{seed}", params={"k": 20, "mode": "image"}).json()
    assert body["source"] == "image"
    assert all(bool(s.HAS[s.IDX[x]]) for x in body["items"])


def test_similar_unknown_item_is_404(svc):
    c, _ = svc
    assert c.get("/similar/not-an-item").status_code == 404


def test_similar_invalid_mode_rejected(svc):
    c, s = svc
    assert c.get(f"/similar/{s.ITEMS[0]}", params={"mode": "foo"}).status_code == 422
