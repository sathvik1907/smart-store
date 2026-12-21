import { Router } from "express";
import Product from "../models/Product.js";
import { parseQuery } from "../search/parse.js";
import { getVocab } from "../search/vocab.js";

const router = Router();
const CANDIDATES = 200;

const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// leftover words rank results inside the filtered set; they never remove results
function score(doc, terms) {
  let s = 0;
  for (const t of terms) {
    const re = new RegExp("\\b" + esc(t), "gi");
    s += 3 * ((doc.title || "").match(re) || []).length + ((doc.description || "").match(re) || []).length;
  }
  return s;
}

router.get("/", async (req, res, next) => {
  try {
    const q = String(req.query.q ?? "").slice(0, 200).trim();
    if (!q) return res.status(400).json({ message: "Type something to search" });
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 24, 1), 48);

    const rawRate = Number(req.query.rate);
    const queryRate = Number.isFinite(rawRate) && rawRate > 0 && rawRate <= 1000 ? rawRate : 1;
    const explicitUsd = /\$\s*\d/.test(q);
    const effectiveRate = explicitUsd ? 1 : queryRate;

    // Normalize non-USD symbols and "Rs"/"INR" prefixes so parseQuery extracts price bounds cleanly
    const normalizedQ = q
      .replace(/[\u20B9\u20AC\u00A3\u00A5]/g, "$")
      .replace(/\b(?:rs\.?|inr)\s*(?=\d)/gi, "$");

    const parsed = parseQuery(normalizedQ, await getVocab());
    if (effectiveRate !== 1) {
      if (parsed.minPrice !== null) parsed.minPrice = Number((parsed.minPrice / effectiveRate).toFixed(2));
      if (parsed.maxPrice !== null) parsed.maxPrice = Number((parsed.maxPrice / effectiveRate).toFixed(2));
    }

    const base = {};
    if (parsed.types.length) base.productType = { $in: parsed.types };
    if (parsed.colours.length) base.colour = { $in: parsed.colours };
    if (parsed.categories.length) base.category = { $in: parsed.categories };
    const price = {};
    if (parsed.minPrice !== null) price.$gte = parsed.minPrice;
    if (parsed.maxPrice !== null) price.$lte = parsed.maxPrice;
    const hasPrice = Object.keys(price).length > 0;
    const hasBase = Object.keys(base).length > 0;
    const reply = (extra) => res.json({ query: q, parsed, ...extra });

    // nothing structured was understood: plain text search over title and description
    if (!hasBase && !hasPrice) {
      if (!parsed.terms.length) return reply({ relaxed: [], total: 0, items: [] });
      const items = await Product.find({ $text: { $search: parsed.terms.join(" ") } }, { score: { $meta: "textScore" } })
        .sort({ score: { $meta: "textScore" } })
        .limit(limit);
      return reply({ relaxed: [], total: items.length, items });
    }

    const run = async (filter) => {
      const [docs, total] = await Promise.all([
        Product.find(filter).sort({ popularity: -1 }).limit(CANDIDATES),
        Product.countDocuments(filter),
      ]);
      return { docs, total };
    };
    let relaxed = [];
    let r = await run(hasPrice ? { ...base, price } : base);
    if (!r.total && hasPrice && hasBase) {
      r = await run(base); // say so in the response instead of silently ignoring the price
      if (r.total) relaxed = ["price"];
    }
    const ranked = parsed.terms.length
      ? r.docs.map((d, i) => ({ d, i, s: score(d, parsed.terms) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.d)
      : r.docs;
    reply({ relaxed, total: r.total, items: ranked.slice(0, limit) });
  } catch (e) { next(e); }
});

export default router;
