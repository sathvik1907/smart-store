import test from "node:test";
import assert from "node:assert/strict";

// Integration tests against the live API. They skip themselves when product attributes are not loaded.
const API = process.env.API_URL || "http://localhost:5000/api";

async function call(path) {
  const res = await fetch(API + path);
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not json */ }
  return { status: res.status, data };
}

let sample;

test("setup: a product with type and colour", async (t) => {
  const r = await call("/products?limit=60");
  sample = r.data.items.find((p) => p.productType && p.colour && !["Unknown", "Undefined"].includes(p.colour) && p.productType !== "Unknown");
  if (!sample) t.skip("product attributes not loaded (run npm run attrs)");
});

test("an empty query is rejected", async () => {
  assert.equal((await call("/search?q=")).status, 400);
});

test("every result satisfies what the parser understood", async (t) => {
  if (!sample) return t.skip("no attributes");
  const r = await call("/search?q=" + encodeURIComponent(`${sample.colour} ${sample.productType}`));
  assert.equal(r.status, 200);
  assert.ok(r.data.parsed.types.includes(sample.productType));
  assert.ok(r.data.parsed.colours.includes(sample.colour));
  assert.ok(r.data.items.length > 0 && r.data.items.length <= 24);
  for (const p of r.data.items) {
    assert.ok(r.data.parsed.types.includes(p.productType));
    assert.ok(r.data.parsed.colours.includes(p.colour));
  }
});

test("price limits are enforced", async (t) => {
  if (!sample) return t.skip("no attributes");
  const cap = Math.ceil(sample.price) + 1;
  const r = await call("/search?q=" + encodeURIComponent(`${sample.productType} under $${cap}`));
  assert.equal(r.status, 200);
  assert.equal(r.data.parsed.maxPrice, cap);
  assert.ok(r.data.items.length > 0);
  for (const p of r.data.items) {
    assert.ok(p.price <= cap);
    assert.equal(p.productType, sample.productType);
  }
});

test("an impossible price relaxes the price and says so", async (t) => {
  if (!sample) return t.skip("no attributes");
  const r = await call("/search?q=" + encodeURIComponent(`${sample.productType} under $0.01`));
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.relaxed, ["price"]);
  assert.ok(r.data.items.length > 0);
});

test("gibberish returns an empty list, not an error", async () => {
  const r = await call("/search?q=zzzzqqqq");
  assert.equal(r.status, 200);
  assert.equal(r.data.items.length, 0);
});
