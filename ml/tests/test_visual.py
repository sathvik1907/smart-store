import io
import json
from pathlib import Path

import numpy as np
import pytest

pytest.importorskip("onnxruntime")
from PIL import Image  # noqa: E402

ART = Path(__file__).resolve().parents[1] / "artifacts"
IMGDIR = Path(r"C:\smartstore-data\images")
NEEDED = ["resnet50.onnx", "image_prep.json", "image_vectors.npy", "image_has.npy", "items.json"]

pytestmark = pytest.mark.skipif(
    not all((ART / n).exists() for n in NEEDED) or not IMGDIR.exists(),
    reason="visual-search model or product photos missing",
)


def _path(items, i):
    return IMGDIR / f"{str(items[i]).zfill(10)}.jpg"


def _bytes(im, fmt="JPEG", **kw):
    b = io.BytesIO()
    im.save(b, format=fmt, **kw)
    return b.getvalue()


@pytest.fixture(scope="module")
def ctx():
    import visual
    items = json.loads((ART / "items.json").read_text())
    vecs = np.load(ART / "image_vectors.npy")
    has = np.load(ART / "image_has.npy")
    session, prep = visual.load_session()
    pick = np.random.default_rng(0).choice(np.where(has)[0], size=15, replace=False)
    return visual, items, vecs, has, session, prep, pick


@pytest.fixture(scope="module")
def client():
    from fastapi.testclient import TestClient
    import service
    return TestClient(service.app)


def _post(c, data, k=12):
    return c.post("/visual-search", params={"k": k}, content=data, headers={"Content-Type": "application/octet-stream"})


def test_serving_embedding_matches_stored_vectors(ctx):
    visual, items, vecs, _, session, prep, pick = ctx
    for i in pick:
        v = visual.embed(session, prep, Image.open(_path(items, i)).convert("RGB"))
        assert float(v @ vecs[i]) > 0.999


@pytest.mark.parametrize("size", [(400, 600), (600, 400), (500, 500), (231, 900), (900, 233), (224, 224)])
def test_preprocess_matches_torchvision_for_any_shape(ctx, size):
    pytest.importorskip("torch")
    models = pytest.importorskip("torchvision.models")
    from vision import preprocess
    _, _, _, _, _, prep, _ = ctx
    w, h = size
    im = Image.fromarray(np.random.default_rng(w * h).integers(0, 255, (h, w, 3), dtype=np.uint8))
    ref = models.ResNet50_Weights.DEFAULT.transforms()(im).numpy()
    assert np.allclose(preprocess(im, prep)[0], ref, atol=1e-4)


def test_uploading_a_catalog_photo_finds_that_product(ctx, client):
    _, items, _, _, _, _, pick = ctx
    for i in pick[:5]:
        body = _post(client, _path(items, i).read_bytes()).json()
        assert items[i] in body["items"][:3]
        assert body["scores"][0] > 0.999


def test_results_only_include_products_with_photos(ctx, client):
    _, items, _, has, _, _, pick = ctx
    idx = {x: i for i, x in enumerate(items)}
    body = _post(client, _path(items, pick[0]).read_bytes(), k=24).json()
    assert len(body["items"]) == 24
    assert all(has[idx[x]] for x in body["items"])


def test_transparent_png_works(client):
    r = _post(client, _bytes(Image.new("RGBA", (300, 500), (0, 0, 0, 0)), "PNG"))
    assert r.status_code == 200 and len(r.json()["items"]) == 12


def test_rejects_bad_uploads(client):
    assert _post(client, b"this is not an image").status_code == 400
    assert _post(client, b"").status_code == 400
    assert _post(client, _bytes(Image.new("RGB", (20, 20)), "GIF")).status_code == 400
    assert _post(client, b"\x00" * (5 * 1024 * 1024 + 1)).status_code == 413
    assert client.post("/visual-search?k=0", content=b"x").status_code == 422


def test_rejects_decompression_bombs(client):
    big = _bytes(Image.new("RGB", (6000, 5000)), "PNG")  # 30 megapixels, a small file
    assert len(big) < 5 * 1024 * 1024
    assert _post(client, big).status_code == 400
