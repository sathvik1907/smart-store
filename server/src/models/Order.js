import mongoose from "mongoose";
const orderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    items: [
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
        title: String,
        price: Number,
        size: String,
        qty: { type: Number, min: 1 },
      },
    ],
    total: Number,
    shippingAddress: {
      fullName: String,
      phone: String,
      address: String,
      city: String,
      postalCode: String,
    },
    paymentMethod: {
      type: String,
      enum: ["upi", "card", "cod"],
      default: "cod",
    },
    status: {
      type: String,
      enum: ["placed", "paid", "shipped", "delivered", "cancelled"],
      default: "placed",
    },
  },
  { timestamps: true }
);
export default mongoose.model("Order", orderSchema);
