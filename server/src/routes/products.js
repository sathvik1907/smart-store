import { Router } from "express";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import Review from "../models/Review.js";
import Order from "../models/Order.js";
import { protect, adminOnly } from "../middleware/auth.js";

const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const { q, category, minPrice, maxPrice, sort = "newest" } = req.query;
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(parseInt(req.query.limit) || 20, 60);

    const filter = {};
    if (q) filter.$text = { $search: q };
    if (category) filter.category = category;
    if (minPrice || maxPrice) {
      filter.price = {};
      if (minPrice) filter.price.$gte = Number(minPrice);
      if (maxPrice) filter.price.$lte = Number(maxPrice);
    }
    const sorts = { newest: { createdAt: -1 }, priceAsc: { price: 1 }, priceDesc: { price: -1 } };

    const [items, total] = await Promise.all([
      Product.find(filter).sort(sorts[sort] || sorts.newest).skip((page - 1) * limit).limit(limit),
      Product.countDocuments(filter),
    ]);
    res.json({ items, total, page, pages: Math.ceil(total / limit) });
  } catch (e) { next(e); }
});

router.get("/categories", async (_req, res, next) => {
  try { res.json(await Product.distinct("category")); } catch (e) { next(e); }
});

router.get("/:id/reviews", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid product ID" });
    const reviews = await Review.find({ product: req.params.id }).sort({ createdAt: -1 }).limit(50);
    res.json(reviews);
  } catch (e) { next(e); }
});

router.post("/:id/reviews", protect, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid product ID" });

    const rating = Math.round(Number(req.body?.rating));
    const comment = String(req.body?.comment || "").trim().slice(0, 1000);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: "Rating must be between 1 and 5" });
    }

    const exists = await Product.exists({ _id: id });
    if (!exists) return res.status(404).json({ message: "Product not found" });

    const verifiedPurchase = Boolean(
      await Order.exists({ user: req.user._id, "items.product": id, status: { $ne: "cancelled" } })
    );

    const review = await Review.findOneAndUpdate(
      { product: id, user: req.user._id },
      { userName: req.user.name, rating, comment, verifiedPurchase },
      { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
    );

    const agg = await Review.aggregate([
      { $match: { product: new mongoose.Types.ObjectId(id) } },
      { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]);
    const avgRating = agg[0] ? Math.round(agg[0].avg * 10) / 10 : 0;
    const reviewCount = agg[0] ? agg[0].count : 0;
    await Product.findByIdAndUpdate(id, { avgRating, reviewCount });

    res.status(201).json({ review, avgRating, reviewCount });
  } catch (e) { next(e); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const p = await Product.findById(req.params.id);
    if (!p) return res.status(404).json({ message: "Product not found" });
    res.json(p);
  } catch (e) { next(e); }
});

router.post("/", protect, adminOnly, async (req, res, next) => {
  try { res.status(201).json(await Product.create(req.body)); } catch (e) { next(e); }
});
router.put("/:id", protect, adminOnly, async (req, res, next) => {
  try { res.json(await Product.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true })); }
  catch (e) { next(e); }
});
router.delete("/:id", protect, adminOnly, async (req, res, next) => {
  try { await Product.findByIdAndDelete(req.params.id); res.status(204).end(); } catch (e) { next(e); }
});

export default router;
