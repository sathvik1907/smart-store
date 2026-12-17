import test from "node:test";
import assert from "node:assert/strict";

// Integration tests against the running API. If the ML service is down, the neural test skips itself.
const API = process.env.API_URL || "http://localhost:5000/api";

async function call(path, { method = "GET", body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not json */ }
  return { status: res.status, data };
}

const stamp = Date.now();
let product;

test("setup: a product", async () => {
  const r = await call("/products?limit=1");
  product = r.data.items[0];
  assert.ok(product);
});

test("popular arm labels every item as popular", async () => {
  const r = await call(`/recommendations?sessionId=ex-${stamp}-p&arm=popular`);
  assert.equal(r.status, 200);
  assert.ok(r.data.items.length > 0);
  for (const p of r.data.items) {
    assert.equal(typeof p.reason.text, "string");
    assert.ok(p.reason.text.length > 0);
    assert.equal(p.reason.type, "popular");
  }
});

test("neural arm explains items with something the user actually did", async (t) => {
  const sid = `ex-${stamp}-n`;
  const ev = await call("/events", { method: "POST", body: { type: "view", productId: product._id, sessionId: sid, source: "detail" } });
  assert.equal(ev.status, 204);
  const r = await call(`/recommendations?sessionId=${sid}&arm=neural`);
  assert.equal(r.status, 200);
  if (r.data.arm === "fallback") return t.skip("ML service is not running");
  assert.ok(r.data.items.length > 0);
  for (const p of r.data.items) {
    assert.ok(["because", "history"].includes(p.reason.type));
    if (p.reason.type === "because") {
      // the only thing this session did was view one product
      assert.equal(String(p.reason.because._id), String(product._id));
      assert.ok(p.reason.text.includes(p.reason.because.title));
    }
  }
});

test("similar products carry a reason", async () => {
  const r = await call(`/products/${product._id}/similar`);
  assert.equal(r.status, 200);
  assert.ok(r.data.items.length > 0);
  for (const p of r.data.items) assert.ok(p.reason && p.reason.text);
});
