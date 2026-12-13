import { Router } from "express";
import mongoose from "mongoose";
import Event from "../models/Event.js";
import { protect, adminOnly, optionalAuth } from "../middleware/auth.js";

const router = Router();
const CLIENT_TYPES = ["view", "add_to_cart"]; // purchases are logged by the server only

router.post("/", optionalAuth, async (req, res, next) => {
  try {
    const { type, productId, sessionId, variant, source } = req.body || {};
    if (!CLIENT_TYPES.includes(type)) return res.status(400).json({ message: "Invalid event type" });
    if (!mongoose.isValidObjectId(productId)) return res.status(400).json({ message: "Invalid product" });
    if (typeof sessionId !== "string" || !sessionId || sessionId.length > 64)
      return res.status(400).json({ message: "Invalid session" });

    await Event.create({
      user: req.user?._id ?? null,
      sessionId,
      product: productId,
      type,
      variant: String(variant || "none").slice(0, 30),
      source: String(source || "").slice(0, 30),
    });
    res.status(204).end();
  } catch (e) { next(e); }
});

// Quick sanity check for admins: totals by type and the most viewed products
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

export default router;