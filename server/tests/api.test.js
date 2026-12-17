import test from "node:test";
import assert from "node:assert/strict";

// Integration tests: they call the running API (npm run dev) and the seeded database.
const API = process.env.API_URL || "http://localhost:5000/api";

async function call(path, { method = "GET", body, token } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not json */ }
  return { status: res.status, data };
}

const stamp = Date.now();
const email = `tester${stamp}@example.com`;
const password = "secret123";
const session = `test-${stamp}`;
let token;
let product;
let adminToken;

test("setup: get a product and an admin token", async () => {
  const list = await call("/products?limit=1");
  assert.equal(list.status, 200);
  product = list.data.items[0];
  assert.ok(product && product._id);
  const login = await call("/auth/login", { method: "POST", body: { email: "admin@store.com", password: "admin123" } });
  assert.equal(login.status, 200);
  adminToken = login.data.token;
});

test("health endpoint", async () => {
  const r = await call("/health");
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
});

test("product listing caps the page size", async () => {
  const r = await call("/products?limit=1000");
  assert.equal(r.status, 200);
  assert.ok(r.data.items.length <= 60);
  assert.ok(r.data.total >= r.data.items.length);
});

test("registration rejects a short password", async () => {
  const r = await call("/auth/register", { method: "POST", body: { name: "T", email, password: "123" } });
  assert.equal(r.status, 400);
});

test("register, duplicate email, login and /me", async () => {
  const reg = await call("/auth/register", { method: "POST", body: { name: "Tester", email, password } });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.role, "user");
  token = reg.data.token;

  const dup = await call("/auth/register", { method: "POST", body: { name: "Tester", email, password } });
  assert.equal(dup.status, 409);

  const bad = await call("/auth/login", { method: "POST", body: { email, password: "wrong-password" } });
  assert.equal(bad.status, 401);

  const ok = await call("/auth/login", { method: "POST", body: { email, password } });
  assert.equal(ok.status, 200);

  const me = await call("/auth/me", { token });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.email, email);
});

test("protected routes need a token", async () => {
  assert.equal((await call("/orders/mine")).status, 401);
  assert.equal((await call("/products", { method: "POST", body: {} })).status, 401);
});

test("a normal user cannot create products or read A/B stats", async () => {
  const create = await call("/products", { method: "POST", token, body: { title: "x", price: 1 } });
  assert.equal(create.status, 403);
  assert.equal((await call("/events/ab", { token })).status, 403);
  assert.equal((await call("/events/stats", { token })).status, 403);
});

test("admin can read A/B stats", async () => {
  const r = await call("/events/ab?mode=real", { token: adminToken });
  assert.equal(r.status, 200);
  assert.ok("warm" in r.data && "cold" in r.data);
});

test("an empty cart is rejected", async () => {
  const r = await call("/orders", { method: "POST", token, body: { items: [] } });
  assert.equal(r.status, 400);
});

test("order totals are computed by the server, not the client", async () => {
  const r = await call("/orders", {
    method: "POST",
    token,
    body: { items: [{ productId: product._id, qty: 2, price: 0.01 }], sessionId: session },
  });
  assert.equal(r.status, 201);
  assert.ok(Math.abs(r.data.total - product.price * 2) < 1e-6);
  assert.equal(r.data.items[0].price, product.price);
});

test("clients cannot log purchase events", async () => {
  const r = await call("/events", { method: "POST", body: { type: "purchase", productId: product._id, sessionId: session } });
  assert.equal(r.status, 400);
});

test("view events are accepted and bad input is rejected", async () => {
  const ok = await call("/events", { method: "POST", body: { type: "view", productId: product._id, sessionId: session, source: "detail" } });
  assert.equal(ok.status, 204);
  const badProduct = await call("/events", { method: "POST", body: { type: "view", productId: "nope", sessionId: session } });
  assert.equal(badProduct.status, 400);
  const badSession = await call("/events", { method: "POST", body: { type: "view", productId: product._id } });
  assert.equal(badSession.status, 400);
});

test("impressions need valid product ids", async () => {
  const empty = await call("/events", { method: "POST", body: { type: "impression", productIds: [], sessionId: session } });
  assert.equal(empty.status, 400);
  const ok = await call("/events", { method: "POST", body: { type: "impression", productIds: [product._id], sessionId: session } });
  assert.equal(ok.status, 204);
});

test("recommendations return items and a stable A/B arm per session", async () => {
  const a = await call(`/recommendations?sessionId=${session}-ab`);
  const b = await call(`/recommendations?sessionId=${session}-ab`);
  assert.equal(a.status, 200);
  assert.ok(a.data.items.length > 0);
  assert.ok(["neural", "popular", "fallback"].includes(a.data.arm));
  assert.equal(a.data.arm, b.data.arm);
});

test("similar products endpoint returns items", async () => {
  const r = await call(`/products/${product._id}/similar`);
  assert.equal(r.status, 200);
  assert.ok(r.data.items.length > 0);
  assert.ok(r.data.items.every((p) => p._id !== product._id));
});

test("similar endpoint returns 404 for an unknown product", async () => {
  const r = await call("/products/000000000000000000000000/similar");
  assert.equal(r.status, 404);
});
