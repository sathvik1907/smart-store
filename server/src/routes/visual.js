import express, { Router } from "express";
import Product from "../models/Product.js";

const router = Router();
const ML = process.env.ML_URL || "http://localhost:8000";
const TYPES = ["image/jpeg", "image/png", "image/webp"];

// The upload is read into memory, forwarded to the ML service and never written to disk.
router.post("/", express.raw({ type: TYPES, limit: "5mb" }), async (req, res, next) => {
  try {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0)
      return res.status(415).json({ message: "Upload a JPEG, PNG or WebP image (max 5 MB)" });

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    let resp;
    try {
      resp = await fetch(`${ML}/visual-search?k=12`, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: req.body,
        signal: ctrl.signal,
      });
    } catch {
      return res.status(503).json({ message: "Visual search is unavailable right now" });
    } finally {
      clearTimeout(timer);
    }
    if (resp.status === 400) return res.status(400).json({ message: "That file is not a readable image" });
    if (resp.status === 413) return res.status(413).json({ message: "Image is too large (max 5 MB)" });
    if (!resp.ok) return res.status(503).json({ message: "Visual search is unavailable right now" });

    const r = await resp.json();
    const docs = await Product.find({ externalId: { $in: r.items } });
    const byExt = new Map(docs.map((d) => [d.externalId, d]));
    const items = r.items
      .map((ext) => byExt.get(ext))
      .filter(Boolean)
      .map((d) => ({ ...d.toObject(), reason: { type: "visual", text: "Looks like your photo" } }));
    res.json({ items, variant: "visual" });
  } catch (e) { next(e); }
});

export default router;
