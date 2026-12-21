import { useEffect, useState } from "react";
import { api, API_BASE } from "../api";
import { PLACEHOLDER } from "../placeholder";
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
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [items, setItems] = useState(null);
  const [samples, setSamples] = useState([]);

  useEffect(() => {
    api("/products?limit=24")
      .then((d) => {
        const garments = (d.items || []).filter((p) => {
          const cat = (p.category || "").toLowerCase();
          return cat.includes("garment") && !cat.includes("accessor");
        });
        setSamples((garments.length >= 4 ? garments : d.items || []).slice(0, 4));
      })
      .catch(() => {});
  }, []);

  useEffect(() => () => {
    if (preview && preview.startsWith("blob:")) URL.revokeObjectURL(preview);
  }, [preview]);

  async function runSearch(file, previewUrl) {
    setError("");
    setItems(null);
    setPreview(previewUrl);
    setBusy(true);
    try {
      let blob;
      try { blob = await shrink(file); } catch { throw new Error("Could not read that image. Try a JPEG, PNG or WebP."); }
      const res = await fetch(`${API_BASE}/api/visual-search`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: blob });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Search failed");
      setItems(data.items);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function handleFile(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Please choose an image file (JPEG, PNG or WebP).");
    if (file.size > 25 * 1024 * 1024) return setError("That image is too large (max 25 MB).");
    runSearch(file, URL.createObjectURL(file));
  }

  function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    handleFile(file);
  }

  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files?.[0]);
  }

  async function onSample(product) {
    setError("");
    setItems(null);
    setPreview(product.imageUrl);
    setBusy(true);
    try {
      const imgRes = await fetch(product.imageUrl);
      if (!imgRes.ok) throw new Error("Could not load sample image.");
      const raw = await imgRes.blob();
      await runSearch(raw, product.imageUrl);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-10 py-4">
      <div className="max-w-2xl mx-auto text-center space-y-3">
        <p className="text-xs uppercase tracking-[0.2em] text-accent">Visual discovery</p>
        <h1 className="font-serif text-3xl md:text-4xl text-ink">Search by photo</h1>
        <p className="text-sm text-muted leading-relaxed">
          Upload a photo of a garment and we show catalog items that look similar in shape, colour, and texture.
          Works best with one item on a plain background. Your photo is used for this search only and is not saved.
        </p>
      </div>

      <div className="max-w-xl mx-auto space-y-6">
        <label
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={
            "flex flex-col items-center justify-center gap-3 border border-dashed p-10 text-center cursor-pointer transition-colors " +
            (dragging
              ? "border-ink bg-sand"
              : "border-muted/60 bg-sand/40 hover:border-ink hover:bg-sand/70")
          }
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="w-7 h-7 text-muted"
          >
            <path d="M12 16V4m0 0-4 4m4-4 4 4" strokeLinecap="square" />
            <path d="M4 17v3h16v-3" strokeLinecap="square" />
          </svg>
          <div className="space-y-1">
            <p className="text-sm font-medium text-ink">Drag &amp; drop a garment photo here, or click to browse</p>
            <p className="text-xs text-muted">JPEG, PNG or WebP up to 25 MB</p>
          </div>
          <span className="mt-2 inline-block bg-ink text-paper text-xs uppercase tracking-[0.14em] px-5 py-2.5 hover:bg-accent transition-colors">
            Choose a photo
          </span>
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFile} />
        </label>

        {samples.length > 0 && (
          <div className="space-y-3">
            <p className="text-xs uppercase tracking-[0.14em] text-muted text-center">Or try with a sample</p>
            <div className="grid grid-cols-4 gap-3">
              {samples.map((p) => (
                <button
                  key={p._id}
                  type="button"
                  disabled={busy}
                  onClick={() => onSample(p)}
                  title={`Search similar to ${p.title}`}
                  className="group block bg-sand border border-rule/70 overflow-hidden hover:border-ink transition-colors disabled:opacity-50"
                >
                  <img
                    src={p.imageUrl}
                    alt={p.title}
                    onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = PLACEHOLDER; }}
                    className="w-full aspect-[4/5] object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {preview && (
        <div className="max-w-xl mx-auto flex items-center gap-4 border-t border-rule pt-6">
          <img src={preview} alt="Your upload" className="w-20 aspect-[4/5] object-cover bg-sand border border-rule/70" />
          <div className="text-sm">
            <p className="text-xs uppercase tracking-[0.14em] text-muted">Query image</p>
            {busy && <p className="text-ink mt-1">Searching catalog...</p>}
            {!busy && items && <p className="text-ink mt-1">Found {items.length} similar items</p>}
          </div>
        </div>
      )}

      {error && <p className="text-center text-sm text-red-700">{error}</p>}
      {items && items.length === 0 && <p className="text-center text-sm text-muted">No similar items found.</p>}
      {items && items.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-10 pt-2">
          {items.map((p) => <ProductCard key={p._id} product={p} />)}
        </div>
      )}
    </div>
  );
}
