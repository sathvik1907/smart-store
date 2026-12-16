import { Router } from "express";
import Event from "../models/Event.js";
import Product from "../models/Product.js";
import { optionalAuth } from "../middleware/auth.js";

const router = Router();
const ML = process.env.ML_URL || "http://localhost:8000";

async function ml(path, body) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 1500);
  try {
    const res = await fetch(ML + path, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error("ML " + res.status);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

// fallback: most purchased products in the events collection, else newest
async function popularIds(limit, exclude = []) {
  const rows = await Event.aggregate([
    { $match: { type: "purchase" } },
    { $group: { _id: "$product", n: { $sum: 1 } } },
    { $sort: { n: -1 } },
    { $limit: limit + exclude.length },
  ]);
  const ids = rows.map((r) => String(r._id)).filter((id) => !exclude.includes(id));
  if (ids.length >= limit) return ids.slice(0, limit);
  const extra = await Product.find({ _id: { $nin: [...ids, ...exclude] } }).limit(limit - ids.length).select("_id");
  return [...ids, ...extra.map((p) => String(p._id))];
}

async function toProducts(externalIds) {
  const docs = await Product.find({ externalId: { $in: externalIds } });
  const byExt = new Map(docs.map((d) => [d.externalId, d]));
  return externalIds.map((e) => byExt.get(e)).filter(Boolean);
}

router.get("/recommendations", optionalAuth, async (req, res, next) => {
  try {
    const sid = String(req.query.sessionId || "").slice(0, 64);
    const who = req.user ? { user: req.user._id } : sid ? { sessionId: sid } : null;
    let history = [];
    if (who) {
      const evs = await Event.find(who).sort({ createdAt: 1 }).limit(200).populate("product", "externalId");
      history = evs.map((e) => e.product?.externalId).filter(Boolean);
    }
    const k = 12;
    try {
      const r = await ml("/recommend", { history, k });
      const items = await toProducts(r.items);
      if (items.length) return res.json({ items, variant: "twotower-" + r.source });
    } catch {
      /* fall through to popularity */
    }
    const ids = await popularIds(k);
    const items = await Product.find({ _id: { $in: ids } });
    res.json({ items, variant: "fallback-popular" });
  } catch (e) { next(e); }
});

router.get("/products/:id/similar", async (req, res, next) => {
  try {
    const p = await Product.findById(req.params.id);
    if (!p) return res.status(404).json({ message: "Product not found" });
    try {
      const r = await ml(`/similar/${encodeURIComponent(p.externalId)}?k=8`);
      const items = await toProducts(r.items);
      if (items.length) return res.json({ items, variant: "similar-" + r.source });
    } catch {
      /* fall through */
    }
    const items = await Product.find({ category: p.category, _id: { $ne: p._id } }).limit(8);
    res.json({ items, variant: "fallback-category" });
  } catch (e) { next(e); }
});

export default router;
