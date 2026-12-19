import json
from pathlib import Path

import numpy as np
import torch
import torchvision.models as models
from PIL import Image

from vision import preprocess

ART = Path(__file__).parent / "artifacts"
IMG = Path(r"C:\smartstore-data\images")

weights = models.ResNet50_Weights.DEFAULT
net = models.resnet50(weights=weights)
net.fc = torch.nn.Identity()
net.eval()
t = weights.transforms()
prep = {
    "resize": int(t.resize_size[0]),
    "crop": int(t.crop_size[0]),
    "mean": [float(x) for x in t.mean],
    "std": [float(x) for x in t.std],
    "interpolation": t.interpolation.value,
}
(ART / "image_prep.json").write_text(json.dumps(prep, indent=2))
print("preprocessing:", prep)

out = ART / "resnet50.onnx"
dummy = torch.zeros(1, 3, prep["crop"], prep["crop"])
kw = dict(input_names=["input"], output_names=["embedding"],
          dynamic_axes={"input": {0: "batch"}, "embedding": {0: "batch"}}, opset_version=17)
try:
    torch.onnx.export(net, dummy, str(out), dynamo=False, **kw)
except TypeError:  # older torch has no dynamo argument
    torch.onnx.export(net, dummy, str(out), **kw)
print(f"wrote {out} ({out.stat().st_size / 1e6:.0f} MB)")

# verify against PyTorch on real product photos
import onnxruntime as ort

sess = ort.InferenceSession(str(out), providers=["CPUExecutionProvider"])
files = sorted(IMG.glob("*.jpg"))[:5]
worst = 1.0
for f in files:
    x = preprocess(Image.open(f), prep)
    with torch.no_grad():
        a = net(torch.from_numpy(x)).numpy()[0]
    b = sess.run(None, {"input": x})[0][0]
    worst = min(worst, float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b))))
print(f"ONNX vs PyTorch cosine on {len(files)} photos: worst {worst:.6f}")
