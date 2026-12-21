import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    externalId: { type: String, index: true }, // ID from the dataset, used by the ML service
    title: { type: String, required: true },
    category: { type: String, index: true },
    productType: { type: String, index: true }, // e.g. Trousers, Dress (from H&M metadata)
    colour: { type: String, index: true },      // coarse master colour, e.g. Black, Blue
    colourGroup: String,
    popularity: { type: Number, default: 0 },   // purchase count, only used to order search results
    price: { type: Number, required: true, min: 0 },
    description: String,
    imageUrl: String,
    avgRating: { type: Number, default: 0 },
    reviewCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);
productSchema.index({ title: "text", description: "text" });
export default mongoose.model("Product", productSchema);
