import { Router } from "express";
import mongoose from "mongoose";
import Event from "../models/Event.js";
import Order from "../models/Order.js";
import { protect, adminOnly, optionalAuth } from "../middleware/auth.js";

const router = Router();
const CLIENT_TYPES = ["view", "add_to_cart", "click", "impression"]; // purchases are server-only
const clip = (v, d = "") => String(v ?? d).slice(0, 30);

router.post("/", optionalAuth, async (req, res, next) => {
  try {
    const { type, productId, productIds, sessionId, variant, source } = req.body || {};
    if (!CLIENT_TYPES.includes(type)) return res.status(400).json({ message: "Invalid event type" });
    if (typeof sessionId !== "string" || !sessionId || sessionId.length > 64)
      return res.status(400).json({ message: "Invalid session" });

    const base = {
      user: req.user?._id ?? null,
      sessionId,
      type,
      variant: clip(variant, "none"),
      source: clip(source),
    };

    if (type === "impression") {
      const ids = Array.isArray(productIds) ? productIds.slice(0, 20) : [];
      if (!ids.length || !ids.every((id) => mongoose.isValidObjectId(id)))
        return res.status(400).json({ message: "Invalid products" });
      await Event.insertMany(ids.map((id) => ({ ...base, product: id })));
    } else {
      if (!mongoose.isValidObjectId(productId)) return res.status(400).json({ message: "Invalid product" });
      await Event.create({ ...base, product: productId });
    }
    res.status(204).end();
  } catch (e) { next(e); }
});

router.get("/stats", protect, adminOnly, async (_req, res, next) => {
  try {
    const [byType, topViewed] = await Promise.all([
      Event.aggregate([{ $group: { _id: "$type", count: { $sum: 1 } } }]),
      Event.aggregate([
        { $match: { type: "view" } },
        { $group: { _id: "$product", views: { $sum: 1 } } },
        { $sort: { views: -1 } },
        { $limit: 5 },
        { $lookup: { from: "products", localField: "_id", foreignField: "_id", as: "product" } },
        { $unwind: "$product" },
        { $project: { views: 1, title: "$product.title" } },
      ]),
    ]);
    res.json({ byType, topViewed });
  } catch (e) { next(e); }
});

router.get("/demand", protect, adminOnly, async (_req, res, next) => {
  try {
    const [topOrdered, topViewed, orderSummary] = await Promise.all([
      Order.aggregate([
        { $match: { status: { $ne: "cancelled" } } },
        { $unwind: "$items" },
        {
          $group: {
            _id: "$items.product",
            title: { $first: "$items.title" },
            unitsSold: { $sum: "$items.qty" },
            orders: { $sum: 1 },
            revenue: { $sum: { $multiply: ["$items.price", "$items.qty"] } },
          },
        },
        { $sort: { unitsSold: -1, revenue: -1 } },
        { $limit: 10 },
        { $lookup: { from: "products", localField: "_id", foreignField: "_id", as: "product" } },
        { $unwind: { path: "$product", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            title: { $ifNull: ["$product.title", "$title"] },
            category: { $ifNull: ["$product.category", "Unknown"] },
            unitsSold: 1,
            orders: 1,
            revenue: 1,
            avgRating: { $ifNull: ["$product.avgRating", 0] },
            reviewCount: { $ifNull: ["$product.reviewCount", 0] },
          },
        },
      ]),
      Event.aggregate([
        { $match: { type: "view", sessionId: { $not: /^sim-/ } } },
        { $group: { _id: "$product", views: { $sum: 1 }, sessions: { $addToSet: "$sessionId" } } },
        { $project: { views: 1, uniqueSessions: { $size: "$sessions" } } },
        { $sort: { views: -1 } },
        { $limit: 10 },
        { $lookup: { from: "products", localField: "_id", foreignField: "_id", as: "product" } },
        { $unwind: "$product" },
        {
          $project: {
            title: "$product.title",
            category: "$product.category",
            price: "$product.price",
            views: 1,
            uniqueSessions: 1,
            avgRating: { $ifNull: ["$product.avgRating", 0] },
            reviewCount: { $ifNull: ["$product.reviewCount", 0] },
          },
        },
      ]),
      Order.aggregate([
        { $match: { status: { $ne: "cancelled" } } },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            totalRevenue: { $sum: "$total" },
          },
        },
      ]),
    ]);

    const totalViews = await Event.countDocuments({ type: "view", sessionId: { $not: /^sim-/ } });
    res.json({
      summary: {
        totalViews,
        totalOrders: orderSummary[0]?.totalOrders || 0,
        totalRevenue: orderSummary[0]?.totalRevenue || 0,
      },
      topOrdered,
      topViewed,
    });
  } catch (e) { next(e); }
});

// ---------- A/B analysis ----------
function erf(x) { // Abramowitz-Stegun 7.1.26
  const sign = Math.sign(x);
  x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const poly = ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
  return sign * (1 - poly * Math.exp(-x * x));
}
const normCdf = (x) => 0.5 * (1 + erf(x / Math.SQRT2));

function compare(a, b) { // a = neural, b = popular; unit = session
  const n1 = a.sessions, n2 = b.sessions;
  if (!n1 || !n2) return null;
  const p1 = a.clickedSessions / n1, p2 = b.clickedSessions / n2;
  const diff = p1 - p2;
  const pool = (a.clickedSessions + b.clickedSessions) / (n1 + n2);
  const se0 = Math.sqrt(pool * (1 - pool) * (1 / n1 + 1 / n2));
  const z = se0 > 0 ? diff / se0 : 0;
  const p = 2 * (1 - normCdf(Math.abs(z)));
  const se = Math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2);
  return { diff, lo: diff - 1.96 * se, hi: diff + 1.96 * se, z, p };
}

async function armStats(source, simMode) {
  const sid = simMode === "sim" ? { $regex: /^sim-/ } : { $not: /^sim-/ };
  const rows = await Event.aggregate([
    { $match: { type: { $in: ["impression", "click"] }, source, variant: { $in: ["neural", "popular"] }, sessionId: sid } },
    { $group: {
        _id: { arm: "$variant", sid: "$sessionId" },
        impressions: { $sum: { $cond: [{ $eq: ["$type", "impression"] }, 1, 0] } },
        clicks: { $sum: { $cond: [{ $eq: ["$type", "click"] }, 1, 0] } },
    } },
    { $group: {
        _id: "$_id.arm",
        sessions: { $sum: 1 },
        clickedSessions: { $sum: { $cond: [{ $gt: ["$clicks", 0] }, 1, 0] } },
        impressions: { $sum: "$impressions" },
        clicks: { $sum: "$clicks" },
    } },
  ]);
  const out = {};
  for (const arm of ["neural", "popular"]) {
    const r = rows.find((x) => x._id === arm) || { sessions: 0, clickedSessions: 0, impressions: 0, clicks: 0 };
    out[arm] = {
      sessions: r.sessions, clickedSessions: r.clickedSessions, impressions: r.impressions, clicks: r.clicks,
      sessionCtr: r.sessions ? r.clickedSessions / r.sessions : 0,
      impressionCtr: r.impressions ? r.clicks / r.impressions : 0,
    };
  }
  return out;
}

router.get("/ab", protect, adminOnly, async (req, res, next) => {
  try {
    const mode = req.query.mode === "sim" ? "sim" : "real";
    const [warm, cold] = await Promise.all([armStats("home-warm", mode), armStats("home-cold", mode)]);
    res.json({ mode, warm, cold, comparison: compare(warm.neural, warm.popular) });
  } catch (e) { next(e); }
});

export default router;
