import mongoose from "mongoose";
const orderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    items: [
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
        title: String,
        price: Number,
        qty: { type: Number, min: 1 },
      },
    ],
    total: Number,
    status: { type: String, enum: ["placed", "paid", "shipped"], default: "placed" },
  },
  { timestamps: true }
);
export default mongoose.model("Order", orderSchema);