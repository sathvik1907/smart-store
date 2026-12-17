import crypto from "crypto";
import { Router } from "express";
import Event from "../models/Event.js";
import Product from "../models/Product.js";
import { optionalAuth } from "../middleware/auth.js";

const router = Router();
const ML = process.env.ML_URL || "http://localhost:8000";
const HISTORY_TYPES = ["view", "add_to_cart", "purchase"]; // never impressions/clicks (feedback loop)

// stable 50/50 split per session
function assignArm(unit) {
  const h = crypto.createHash("sha256").update("recs-exp-v1:" + unit).digest();
  return h[0] % 2 === 0 ? "neural" : "popular";
}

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

// Attach the explanation computed by the model service to each product.
// Reasons come from the model's own score decomposition, never from templates chosen at random.
async function withReasons(products, reasons) {
  const list = Array.isArray(reasons) ? reasons : [];
  const byItem = new Map(list.map((r) => [r.item, r]));
  const becauseExt = [...new Set(list.map((r) => r.because).filter(Boolean))];
  const bp = becauseExt.length
    ? await Product.find({ externalId: { $in: becauseExt } }).select("title externalId")
    : [];
  const bpByExt = new Map(bp.map((p) => [p.externalId, p]));
  return products.map((p) => {
    const r = byItem.get(p.externalId);
    let reason = { type: "model", text: "Recommended for you" };
    if (r?.type === "because" && bpByExt.has(r.because)) {
      const b = bpByExt.get(r.because);
      reason = { type: "because", text: `Based on your interest in ${b.title}`, because: { _id: b._id, title: b.title } };
    } else if (r?.type === "popular") {
      reason = { type: "popular", text: "Popular right now" };
    } else if (r?.type === "history") {
      reason = { type: "history", text: "Matches your recent activity" };
    }
    return { ...p.toObject(), reason };
  });
}

router.get("/recommendations", optionalAuth, async (req, res, next) => {
  try {
    const sid = String(req.query.sessionId || "").slice(0, 64);
    const unit = sid || String(req.user?._id || "");
    let arm = unit ? assignArm(unit) : "neural";
    // dev-only override for testing
    if (process.env.NODE_ENV !== "production" && ["neural", "popular"].includes(req.query.arm)) arm = req.query.arm;

    const who = req.user ? { user: req.user._id } : sid ? { sessionId: sid } : null;
    let history = [];
    if (who) {
      const evs = await Event.find({ ...who, type: { $in: HISTORY_TYPES } })
        .sort({ createdAt: 1 }).limit(200).populate("product", "externalId");
      history = evs.map((e) => e.product?.externalId).filter(Boolean);
    }
    const warm = history.length > 0;
    const k = 12;
    try {
      // the popular arm sends an empty history, so the service returns its recent-popularity list
      const r = await ml("/recommend", { history: arm === "neural" ? history : [], k });
      const prods = await toProducts(r.items);
      if (prods.length) {
        const items = await withReasons(prods, r.reasons);
        return res.json({ items, arm, warm, variant: `${arm}-${r.source}` });
      }
    } catch {
      /* fall through to popularity */
    }
    const ids = await popularIds(k);
    const docs = await Product.find({ _id: { $in: ids } });
    const items = docs.map((p) => ({ ...p.toObject(), reason: { type: "popular", text: "Popular in the store" } }));
    res.json({ items, arm: "fallback", warm, variant: "fallback-popular" });
  } catch (e) { next(e); }
});

router.get("/products/:id/similar", async (req, res, next) => {
  try {
    const p = await Product.findById(req.params.id);
    if (!p) return res.status(404).json({ message: "Product not found" });
    try {
      const r = await ml(`/similar/${encodeURIComponent(p.externalId)}?k=8`);
      const prods = await toProducts(r.items);
      if (prods.length) {
        const text = r.source === "image" ? "Looks similar" : "Similar buying patterns";
        const items = prods.map((x) => ({ ...x.toObject(), reason: { type: "similar-" + r.source, text } }));
        return res.json({ items, variant: "similar-" + r.source });
      }
    } catch {
      /* fall through */
    }
    const docs = await Product.find({ category: p.category, _id: { $ne: p._id } }).limit(8);
    const items = docs.map((x) => ({ ...x.toObject(), reason: { type: "category", text: "Same category" } }));
    res.json({ items, variant: "fallback-category" });
  } catch (e) { next(e); }
});

export default router;
