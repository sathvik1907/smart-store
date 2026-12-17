import { Router } from "express";
import mongoose from "mongoose";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Event from "../models/Event.js";
import { protect } from "../middleware/auth.js";

const router = Router();
const MAX_LINES = 50;
const MAX_QTY = 20;

router.post("/", protect, async (req, res, next) => {
  try {
    const { items } = req.body || {};
    if (!Array.isArray(items) || !items.length) return res.status(400).json({ message: "Cart is empty" });
    if (items.length > MAX_LINES) return res.status(400).json({ message: `At most ${MAX_LINES} lines per order` });
    if (!items.every((i) => i && mongoose.isValidObjectId(i.productId)))
      return res.status(400).json({ message: "Invalid product in cart" });

    const ids = [...new Set(items.map((i) => String(i.productId)))];
    const products = await Product.find({ _id: { $in: ids } });
    const byId = new Map(products.map((p) => [String(p._id), p]));

    const lines = items.map((i) => {
      const p = byId.get(String(i.productId));
      if (!p) throw Object.assign(new Error("Product no longer exists"), { status: 400 });
      const qty = Math.min(MAX_QTY, Math.max(1, Math.floor(Number(i.qty)) || 1));
      return { product: p._id, title: p.title, price: p.price, qty };
    });
    const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
    const order = await Order.create({ user: req.user._id, items: lines, total });

    // log purchases for the recommender; never fail the order if logging fails
    Event.insertMany(
      lines.map((l) => ({
        user: req.user._id,
        sessionId: String(req.body.sessionId || "server").slice(0, 64),
        product: l.product,
        type: "purchase",
      }))
    ).catch((err) => console.error("Event logging failed:", err.message));

    res.status(201).json(order);
  } catch (e) { next(e); }
});

router.get("/mine", protect, async (req, res, next) => {
  try { res.json(await Order.find({ user: req.user._id }).sort({ createdAt: -1 })); } catch (e) { next(e); }
});

export default router;
