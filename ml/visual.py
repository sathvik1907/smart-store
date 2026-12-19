import io
import json
from pathlib import Path

import numpy as np
from fastapi import APIRouter, HTTPException, Query, Request
from PIL import Image, ImageOps
from starlette.concurrency import run_in_threadpool

from vision import preprocess, to_rgb

try:
    import onnxruntime as ort
except ImportError:  # the rest of the service works without visual search
    ort = None

ART = Path(__file__).parent / "artifacts"
MAX_UPLOAD = 5 * 1024 * 1024
MAX_PIXELS = 25_000_000


def load_session():
    model, prep = ART / "resnet50.onnx", ART / "image_prep.json"
    if ort is None or not model.exists() or not prep.exists():
        return None, None
    return ort.InferenceSession(str(model), providers=["CPUExecutionProvider"]), json.loads(prep.read_text())


def embed(session, prep, im):
    x = preprocess(im, prep)
    v = session.run(None, {"input": x})[0][0].astype("float32")
    return v / max(float(np.linalg.norm(v)), 1e-12)


def decode(data):
    """Bytes -> RGB image, or None when the upload is not a safe, supported image."""
    try:
        im = Image.open(io.BytesIO(data))
        if im.format not in ("JPEG", "PNG", "WEBP"):
            return None
        if im.size[0] * im.size[1] > MAX_PIXELS:  # checked before the pixels are decoded
            return None
        im.load()
        return to_rgb(ImageOps.exif_transpose(im))
    except Exception:
        return None


def make_router(IMG, HAS, ITEMS, top_k):
    router = APIRouter()
    session, prep = load_session()

    @router.get("/visual-search/status")
    def status():
        return {"available": session is not None}

    @router.post("/visual-search")
    async def visual_search(request: Request, k: int = Query(12, ge=1, le=24)):
        if session is None:
            raise HTTPException(status_code=503, detail="visual search model not available")
        data = await request.body()
        if not data:
            raise HTTPException(status_code=400, detail="empty upload")
        if len(data) > MAX_UPLOAD:
            raise HTTPException(status_code=413, detail="image too large")

        def work():
            im = decode(data)
            if im is None:
                return None
            v = embed(session, prep, im)
            scores = IMG @ v  # float32 x float32: no copy of the 49 MB matrix
            scores[~HAS] = -np.inf  # only products that have a photo
            return top_k(scores, k, set()), scores

        res = await run_in_threadpool(work)
        if res is None:
            raise HTTPException(status_code=400, detail="not a supported image")
        out, scores = res
        return {"items": [ITEMS[i] for i in out], "scores": [round(float(scores[i]), 4) for i in out]}

    return router
