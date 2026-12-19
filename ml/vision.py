import numpy as np
from PIL import Image

RESAMPLE = {
    "bilinear": Image.Resampling.BILINEAR,
    "bicubic": Image.Resampling.BICUBIC,
    "nearest": Image.Resampling.NEAREST,
}


def to_rgb(im):
    """Flatten transparency onto white, then convert to RGB."""
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
        im = Image.alpha_composite(bg, im)
    return im.convert("RGB")


def preprocess(im, prep):
    """Pillow/numpy version of torchvision's ImageClassification transform: resize the short side,
    centre crop, scale to [0, 1], normalise. Returns float32 (1, 3, crop, crop)."""
    im = im.convert("RGB")
    w, h = im.size
    r, c = int(prep["resize"]), int(prep["crop"])
    if w <= h:
        nw, nh = r, int(r * h / w)
    else:
        nh, nw = r, int(r * w / h)
    im = im.resize((nw, nh), RESAMPLE[prep["interpolation"]])
    left, top = int(round((nw - c) / 2.0)), int(round((nh - c) / 2.0))
    im = im.crop((left, top, left + c, top + c))
    a = np.asarray(im, dtype=np.float32) / 255.0
    a = (a - np.array(prep["mean"], dtype=np.float32)) / np.array(prep["std"], dtype=np.float32)
    return np.ascontiguousarray(a.transpose(2, 0, 1)[None], dtype=np.float32)
