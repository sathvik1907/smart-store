import mongoose from "mongoose";
import { Router } from "express";
import Product from "../models/Product.js";

const router = Router();
const ML = process.env.ML_URL || "http://localhost:8000";

router.get("/products/:id/look", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Product not found" });
    const p = await Product.findById(req.params.id);
    if (!p) return res.status(404).json({ message: "Product not found" });
    let r;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1500);
    try {
      const resp = await fetch(`${ML}/look/${encodeURIComponent(p.externalId)}?k=6`, { signal: ctrl.signal });
      if (!resp.ok) throw new Error("ML " + resp.status);
      r = await resp.json();
    } catch {
      return res.json({ items: [], variant: "look-unavailable" }); // the UI hides the row
    } finally {
      clearTimeout(t);
    }
    const docs = await Product.find({ externalId: { $in: r.items } });
    const byExt = new Map(docs.map((d) => [d.externalId, d]));
    const items = r.items
      .map((ext, i) => {
        const d = byExt.get(ext);
        if (!d) return null;
        const text = r.sources[i] === "basket" ? "Often bought together" : "Popular with this kind of item";
        return { ...d.toObject(), reason: { type: r.sources[i], text } };
      })
      .filter(Boolean);
    res.json({ items, variant: "look" });
  } catch (e) { next(e); }
});

export default router;
