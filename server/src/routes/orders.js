import { Router } from "express";
import mongoose from "mongoose";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Event from "../models/Event.js";
import { protect, adminOnly } from "../middleware/auth.js";

const router = Router();
const MAX_LINES = 50;
const MAX_QTY = 20;
const STATUSES = ["placed", "paid", "shipped", "delivered", "cancelled"];
const PAYMENTS = ["upi", "card", "cod"];
const SIZES = ["XS", "S", "M", "L", "XL", "One Size"];
const clean = (v, max = 120) => String(v || "").trim().slice(0, max);

router.post("/", protect, async (req, res, next) => {
  try {
    const { items, shippingAddress, paymentMethod } = req.body || {};
    if (!Array.isArray(items) || !items.length) return res.status(400).json({ message: "Cart is empty" });
    if (items.length > MAX_LINES) return res.status(400).json({ message: `At most ${MAX_LINES} lines per order` });
    if (!items.every((i) => i && mongoose.isValidObjectId(i.productId)))
      return res.status(400).json({ message: "Invalid product in cart" });

    let addr;
    if (shippingAddress != null) {
      addr = {
        fullName: clean(shippingAddress?.fullName, 100),
        phone: clean(shippingAddress?.phone, 24),
        address: clean(shippingAddress?.address, 200),
        city: clean(shippingAddress?.city, 80),
        postalCode: clean(shippingAddress?.postalCode, 20),
      };
      if (!addr.fullName || !addr.address || !addr.city || !addr.postalCode) {
        return res.status(400).json({ message: "Please complete your shipping address" });
      }
    }
    const method = PAYMENTS.includes(paymentMethod) ? paymentMethod : "cod";

    const ids = [...new Set(items.map((i) => String(i.productId)))];
    const products = await Product.find({ _id: { $in: ids } });
    const byId = new Map(products.map((p) => [String(p._id), p]));

    const lines = items.map((i) => {
      const p = byId.get(String(i.productId));
      if (!p) throw Object.assign(new Error("Product no longer exists"), { status: 400 });
      const qty = Math.min(MAX_QTY, Math.max(1, Math.floor(Number(i.qty)) || 1));
      const size = SIZES.includes(i.size) ? i.size : "";
      return { product: p._id, title: p.title, price: p.price, qty, ...(size ? { size } : {}) };
    });
    const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
    const order = await Order.create({
      user: req.user._id,
      items: lines,
      total,
      ...(addr ? { shippingAddress: addr } : {}),
      paymentMethod: method,
    });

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

router.get("/", protect, adminOnly, async (_req, res, next) => {
  try {
    const orders = await Order.find()
      .populate("user", "name email")
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (e) { next(e); }
});

router.patch("/:id/status", protect, adminOnly, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid order ID" });
    if (!STATUSES.includes(status)) return res.status(400).json({ message: "Invalid status" });
    const order = await Order.findByIdAndUpdate(id, { status }, { new: true }).populate("user", "name email");
    if (!order) return res.status(404).json({ message: "Order not found" });
    res.json(order);
  } catch (e) { next(e); }
});

export default router;
