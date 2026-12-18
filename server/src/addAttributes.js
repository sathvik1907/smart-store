import "dotenv/config";
import fs from "fs";
import mongoose from "mongoose";
import { parse } from "csv-parse/sync";
import Product from "./models/Product.js";

const file = new URL("../../data/attributes.csv", import.meta.url);
if (!fs.existsSync(file)) {
  console.error("data/attributes.csv not found. Run: python ml/export_attributes.py");
  process.exit(1);
}
const rows = parse(fs.readFileSync(file), { columns: true, skip_empty_lines: true });

await mongoose.connect(process.env.MONGO_URI);
const res = await Product.bulkWrite(
  rows.map((r) => ({
    updateOne: {
      filter: { externalId: r.externalId },
      update: { $set: { productType: r.productType, colour: r.colour, colourGroup: r.colourGroup, popularity: Number(r.popularity) || 0 } },
    },
  })),
  { ordered: false }
);
console.log(`attributes: ${rows.length} rows | matched ${res.matchedCount} | modified ${res.modifiedCount}`);
await mongoose.disconnect();
