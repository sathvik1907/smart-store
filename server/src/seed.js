import "dotenv/config";
import fs from "fs";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { parse } from "csv-parse/sync";
import Product from "./models/Product.js";
import User from "./models/User.js";

await mongoose.connect(process.env.MONGO_URI);
await Product.deleteMany({});
await mongoose.connection.collection("events").deleteMany({});
await mongoose.connection.collection("orders").deleteMany({});

const csvPath = new URL("../../data/products.csv", import.meta.url);
let products;
if (fs.existsSync(csvPath)) {
  products = parse(fs.readFileSync(csvPath), { columns: true, skip_empty_lines: true })
    .map((r) => ({ ...r, price: Number(r.price) }));
} else {
  const cats = ["Shirts", "Jeans", "Shoes", "Jackets", "Dresses", "Accessories"];
  products = Array.from({ length: 300 }, (_, i) => ({
    externalId: String(i + 1),
    title: `${cats[i % cats.length]} Item ${i + 1}`,
    category: cats[i % cats.length],
    price: Math.round((10 + Math.random() * 90) * 100) / 100,
    description: `Sample description for product ${i + 1}.`,
    imageUrl: `https://picsum.photos/seed/p${i + 1}/400/500`,
  }));
}
await Product.insertMany(products);

await User.deleteMany({ email: "admin@store.com" });
await User.create({ name: "Admin", email: "admin@store.com", password: await bcrypt.hash("admin123", 10), role: "admin" });

console.log(`Seeded ${products.length} products and an admin user`);
await mongoose.disconnect();