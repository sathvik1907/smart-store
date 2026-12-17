import "dotenv/config";
import mongoose from "mongoose";
import Event from "./models/Event.js";

const API = process.env.API_URL || "http://localhost:5000/api";
const args = process.argv.slice(2);
const N = Number(args.find((a) => a.startsWith("--n="))?.split("=")[1] || 400);

if (args.includes("--clean")) {
  await mongoose.connect(process.env.MONGO_URI);
  const r = await Event.deleteMany({ sessionId: /^sim-/ });
  console.log(`Deleted ${r.deletedCount} simulated events`);
  await mongoose.disconnect();
  process.exit(0);
}

async function j(path, body) {
  const res = await fetch(API + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return res.status === 204 ? null : res.json();
}

const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
// ASSUMED user behaviour (not measured): 10% click chance on items in the favourite category, 3% otherwise
const P_FAV = 0.10, P_OTHER = 0.03;

const cats = await j("/products/categories");
const tag = Date.now().toString(36);
const tally = {};
let skipped = 0;

for (let i = 0; i < N; i++) {
  const sid = `sim-${tag}-${i}`;
  const fav = cats[Math.floor(Math.random() * cats.length)];
  const first = await j(`/products?category=${encodeURIComponent(fav)}&limit=20&page=1`);
  const pg = 1 + Math.floor(Math.random() * Math.min(first.pages, 10));
  const list = pg === 1 ? first : await j(`/products?category=${encodeURIComponent(fav)}&limit=20&page=${pg}`);
  for (const p of shuffle(list.items).slice(0, 3)) {
    await j("/events", { type: "view", productId: p._id, sessionId: sid, source: "detail" });
  }

  const rec = await j(`/recommendations?sessionId=${sid}`); // the arm comes from the real assignment
  if (rec.arm === "fallback" || !rec.items.length) { skipped++; continue; }
  const shown = rec.items.slice(0, 8);
  const source = rec.warm ? "home-warm" : "home-cold";
  await j("/events", { type: "impression", productIds: shown.map((p) => p._id), sessionId: sid, variant: rec.arm, source });

  let clicked = false;
  for (const p of shown) {
    if (Math.random() < (p.category === fav ? P_FAV : P_OTHER)) {
      await j("/events", { type: "click", productId: p._id, sessionId: sid, variant: rec.arm, source });
      clicked = true;
    }
  }
  const t = (tally[rec.arm] ||= { sessions: 0, clicked: 0 });
  t.sessions++;
  if (clicked) t.clicked++;
}

console.log("SIMULATED sessions (assumed click model):", tally, skipped ? `| skipped ${skipped} (ML service down?)` : "");
