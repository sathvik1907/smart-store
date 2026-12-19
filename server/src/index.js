import "dotenv/config";
import express from "express";
import cors from "cors";
import morgan from "morgan";
import mongoose from "mongoose";
import authRoutes from "./routes/auth.js";
import productRoutes from "./routes/products.js";
import orderRoutes from "./routes/orders.js";
import eventRoutes from "./routes/events.js";
import recRoutes from "./routes/recs.js";
import lookRoutes from "./routes/look.js";
import searchRoutes from "./routes/search.js";
import visualRoutes from "./routes/visual.js";
import { securityHeaders, makeLimiter } from "./security.js";

const secret = process.env.JWT_SECRET || "";
if (secret.length < 16 || secret.startsWith("change_this")) {
  if (process.env.NODE_ENV === "production") {
    console.error("JWT_SECRET is missing, too short or still a placeholder. Refusing to start.");
    process.exit(1);
  }
  console.warn("WARNING: JWT_SECRET is missing, short or a placeholder. Use a long random value.");
}

const IMAGES_DIR = process.env.IMAGES_DIR || "C:/smartstore-data/images";
const origins = (process.env.CLIENT_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean);

const app = express();
if (process.env.TRUST_PROXY) {
  // set when running behind a reverse proxy so rate limits use the real client IP
  const n = Number(process.env.TRUST_PROXY);
  app.set("trust proxy", Number.isNaN(n) ? process.env.TRUST_PROXY : n);
}
app.use(securityHeaders);
app.use(cors(origins.length ? { origin: origins } : undefined));
app.use(express.json({ limit: "100kb" }));
app.use(morgan("dev"));

app.use("/images", express.static(IMAGES_DIR, { maxAge: "7d" }));
app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.use("/api", makeLimiter({ windowMs: 15 * 60 * 1000, limit: 1500 }));
app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/events", makeLimiter({ windowMs: 60 * 1000, limit: 240 }), eventRoutes);
app.use("/api", recRoutes);
app.use("/api", lookRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/visual-search", makeLimiter({ windowMs: 60 * 1000, limit: 20, message: "Too many photo searches, please wait a minute." }), visualRoutes);

// central error handler
app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  const hide = status >= 500 && process.env.NODE_ENV === "production";
  res.status(status).json({ message: hide ? "Server error" : err.message || "Server error" });
});

await mongoose.connect(process.env.MONGO_URI);
console.log("MongoDB connected");
app.listen(process.env.PORT, () => console.log(`API on :${process.env.PORT}`));
