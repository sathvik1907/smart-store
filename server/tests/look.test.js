import test from "node:test";
import assert from "node:assert/strict";

// Integration tests against the live API. They skip themselves when the ML service or look artifact is missing.
const API = process.env.API_URL || "http://localhost:5000/api";

async function call(path) {
  const res = await fetch(API + path);
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not json */ }
  return { status: res.status, data };
}

test("complete the look returns complementary items with honest reasons", async (t) => {
  const list = await call("/products?category=" + encodeURIComponent("Garment Upper body") + "&limit=1");
  const p = list.data.items[0];
  if (!p) return t.skip("no H&M data seeded");
  const r = await call(`/products/${p._id}/look`);
  assert.equal(r.status, 200);
  if (!r.data.items.length) return t.skip("ML service or look artifact not available");
  for (const x of r.data.items) {
    assert.notEqual(x._id, p._id);
    assert.notEqual(x.category, "Garment Upper body"); // never the same kind of garment
    assert.ok(["Often bought together", "Popular with this kind of item"].includes(x.reason.text));
  }
});

test("complete the look: unknown or invalid ids give 404", async () => {
  assert.equal((await call("/products/000000000000000000000000/look")).status, 404);
  assert.equal((await call("/products/not-an-id/look")).status, 404);
});
