import "dotenv/config";
import mongoose from "mongoose";
import Product from "./models/Product.js";
import { buildVocab, parseQuery } from "./search/parse.js";

// Checks that every product type and colour in the catalog can be recovered from text.
// It does NOT measure how real shoppers phrase queries.
await mongoose.connect(process.env.MONGO_URI);
const [types, colours, categories] = await Promise.all([
  Product.distinct("productType"), Product.distinct("colour"), Product.distinct("category"),
]);
const vocab = buildVocab({ types, colours, categories });
const bad = new Set(["unknown", "undefined"]);
const real = (arr) => arr.filter((v) => typeof v === "string" && !bad.has(v.toLowerCase()));

const failT = real(types).filter((t) => !parseQuery(`${t} under 50`, vocab).types.includes(t));
const failC = real(colours).filter((c) => !parseQuery(`${c} dress`, vocab).colours.includes(c));
console.log(`product types recovered: ${real(types).length - failT.length}/${real(types).length}`, failT.length ? "| failed: " + failT.join(", ") : "");
console.log(`colours recovered:       ${real(colours).length - failC.length}/${real(colours).length}`, failC.length ? "| failed: " + failC.join(", ") : "");

const sample = await Product.aggregate([
  { $match: { productType: { $exists: true, $nin: ["Unknown", "Undefined"] }, colour: { $exists: true, $nin: ["Unknown", "Undefined"] } } },
  { $sample: { size: 300 } },
]);
let ok = 0;
const miss = [];
for (const p of sample) {
  const cap = Math.ceil(p.price) + 1;
  const r = parseQuery(`${p.colour} ${p.productType} under $${cap}`, vocab);
  if (r.types.includes(p.productType) && r.colours.includes(p.colour) && r.maxPrice === cap) ok++;
  else miss.push(`${p.colour} ${p.productType}`);
}
console.log(`generated "colour type under $N" queries parsed exactly: ${ok}/${sample.length}`, miss.length ? "| e.g. " + [...new Set(miss)].slice(0, 5).join("; ") : "");
await mongoose.disconnect();
