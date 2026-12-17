import test from "node:test";
import assert from "node:assert/strict";

// Integration tests: run against the live API (npm run dev) and the seeded database.
const API = process.env.API_URL || "http://localhost:5000/api";

async function raw(path, { method = "GET", body, token, text } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: text ?? (body ? JSON.stringify(body) : undefined),
  });
  const t = await res.text();
  let data = null;
  try { data = t ? JSON.parse(t) : null; } catch { /* not json */ }
  return { status: res.status, data, headers: res.headers };
}

const stamp = Date.now();
let token;
let product;

test("setup: a product and a fresh user", async () => {
  const list = await raw("/products?limit=1");
  product = list.data.items[0];
  const reg = await raw("/auth/register", {
    method: "POST",
    body: { name: "Hardening", email: `hard${stamp}@example.com`, password: "secret123" },
  });
  assert.equal(reg.status, 201);
  token = reg.data.token;
});

test("security headers are present", async () => {
  const r = await raw("/health");
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
});

test("login rejects a NoSQL operator in the email", async () => {
  const r = await raw("/auth/login", { method: "POST", body: { email: { $gt: "" }, password: "whatever1" } });
  assert.equal(r.status, 400);
});

test("register rejects non-string fields", async () => {
  const r = await raw("/auth/register", {
    method: "POST",
    body: { name: { $ne: 1 }, email: `x${stamp}@example.com`, password: "secret123" },
  });
  assert.equal(r.status, 400);
});

test("oversized JSON bodies are rejected with 413", async () => {
  const r = await raw("/auth/login", { method: "POST", text: JSON.stringify({ email: "a@b.co", password: "x".repeat(200_000) }) });
  assert.equal(r.status, 413);
});

test("an order with too many lines is rejected", async () => {
  const items = Array.from({ length: 51 }, () => ({ productId: product._id, qty: 1 }));
  const r = await raw("/orders", { method: "POST", token, body: { items } });
  assert.equal(r.status, 400);
});

test("order quantity is capped at 20", async () => {
  const r = await raw("/orders", { method: "POST", token, body: { items: [{ productId: product._id, qty: 9999 }] } });
  assert.equal(r.status, 201);
  assert.equal(r.data.items[0].qty, 20);
  assert.ok(Math.abs(r.data.total - product.price * 20) < 1e-6);
});

test("an invalid product id in the cart is rejected", async () => {
  const r = await raw("/orders", { method: "POST", token, body: { items: [{ productId: "nope", qty: 1 }] } });
  assert.equal(r.status, 400);
});
