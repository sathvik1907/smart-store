import mongoose from "mongoose";
const productSchema = new mongoose.Schema(
  {
    externalId: { type: String, index: true }, // ID from the dataset, used later by the ML service
    title: { type: String, required: true },
    category: { type: String, index: true },
    price: { type: Number, required: true, min: 0 },
    description: String,
    imageUrl: String,
  },
  { timestamps: true }
);
productSchema.index({ title: "text", description: "text" });
export default mongoose.model("Product", productSchema);