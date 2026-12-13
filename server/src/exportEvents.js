import "dotenv/config";
import fs from "fs";
import mongoose from "mongoose";
import Event from "./models/Event.js";

await mongoose.connect(process.env.MONGO_URI);
const dir = new URL("../../data/", import.meta.url);
fs.mkdirSync(dir, { recursive: true });
const out = fs.createWriteStream(new URL("events.csv", dir));
out.write("user_id,session_id,product_id,type,variant,source,timestamp\n");

let n = 0;
for await (const e of Event.find().sort({ createdAt: 1 }).lean().cursor()) {
  out.write([e.user ?? "", e.sessionId, e.product, e.type, e.variant, e.source, e.createdAt.toISOString()].join(",") + "\n");
  n++;
}
out.end();
console.log(`Exported ${n} events to data/events.csv`);
await mongoose.disconnect();