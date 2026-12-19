import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";

// Integration tests against the live API. The upload test skips itself when the ML service or model is not available.
const API = process.env.API_URL || "http://localhost:5000/api";

function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const t = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}
function png(w, h, [r, g, b]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const row = Buffer.alloc(1 + w * 3);
  for (let x = 0; x < w; x++) { row[1 + x * 3] = r; row[2 + x * 3] = g; row[3 + x * 3] = b; }
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function upload(body, type = "image/png") {
  const res = await fetch(API + "/visual-search", { method: "POST", headers: type ? { "Content-Type": type } : {}, body });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not json */ }
  return { status: res.status, data };
}

test("unsupported content types are rejected", async () => {
  assert.equal((await upload(Buffer.from("hello"), "text/plain")).status, 415);
});

test("bytes that are not an image are rejected", async (t) => {
  const r = await upload(Buffer.from("this is not an image"), "image/png");
  if (r.status === 503) return t.skip("ML service or visual model not available");
  assert.equal(r.status, 400);
});

test("a valid image returns products with a visual reason", async (t) => {
  const r = await upload(png(64, 64, [200, 30, 30]));
  if (r.status === 503) return t.skip("ML service or visual model not available");
  assert.equal(r.status, 200);
  assert.ok(r.data.items.length > 0);
  for (const p of r.data.items) assert.equal(p.reason.text, "Looks like your photo");
});

test("oversized uploads are rejected", async () => {
  assert.equal((await upload(Buffer.alloc(6 * 1024 * 1024), "image/png")).status, 413);
});
