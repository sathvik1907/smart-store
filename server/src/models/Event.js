import mongoose from "mongoose";

const eventSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    sessionId: { type: String, required: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    type: { type: String, enum: ["view", "add_to_cart", "purchase", "impression", "click"], required: true },
    variant: { type: String, default: "none" }, // A/B arm: "neural" or "popular"
    source: { type: String, default: "" },      // e.g. "detail", "home-warm", "home-cold"
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

eventSchema.index({ user: 1, createdAt: -1 });
eventSchema.index({ sessionId: 1, createdAt: -1 });
eventSchema.index({ product: 1, type: 1 });
eventSchema.index({ type: 1, source: 1, variant: 1 });

export default mongoose.model("Event", eventSchema);
