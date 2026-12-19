import { useEffect, useState } from "react";
import ProductCard from "../components/ProductCard";

const MAX_SIDE = 1024;

// Shrink phone photos in the browser: faster upload, and well under the 5 MB limit.
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * scale));
  c.height = Math.max(1, Math.round(bmp.height * scale));
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", 0.9)
  );
}

export default function VisualSearch() {
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [items, setItems] = useState(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setItems(null);
    if (!file.type.startsWith("image/")) return setError("Please choose an image file (JPEG, PNG or WebP).");
    if (file.size > 25 * 1024 * 1024) return setError("That image is too large (max 25 MB).");
    setPreview(URL.createObjectURL(file));
    setBusy(true);
    try {
      let blob;
      try { blob = await shrink(file); } catch { throw new Error("Could not read that image. Try a JPEG, PNG or WebP."); }
      const res = await fetch("/api/visual-search", { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: blob });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Search failed");
      setItems(data.items);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Search by photo</h1>
      <p className="text-sm text-gray-600">
        Upload a photo of a garment and we show catalog items that look similar (shape, colour, texture).
        It works best with a clear picture of one item on a plain background. Your photo is used for this search
        only and is not saved by this app.
      </p>
      <label className="inline-block bg-black text-white text-sm px-4 py-2 rounded cursor-pointer">
        Choose a photo
        <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFile} />
      </label>
      {preview && <img src={preview} alt="Your upload" className="w-40 rounded border" />}
      {busy && <p>Searching...</p>}
      {error && <p className="text-red-600">{error}</p>}
      {items && items.length === 0 && <p>No similar items found.</p>}
      {items && items.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {items.map((p) => <ProductCard key={p._id} product={p} />)}
        </div>
      )}
    </div>
  );
}
