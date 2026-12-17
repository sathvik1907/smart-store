import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { makeLimiter, securityHeaders } from "../src/security.js";

test("rate limiter answers 429 after the limit and sets security headers", async () => {
  delete process.env.RATE_LIMIT_DISABLED;
  const app = express();
  app.use(securityHeaders);
  app.use(makeLimiter({ windowMs: 60_000, limit: 3 }));
  app.get("/ping", (_req, res) => res.json({ ok: true }));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const codes = [];
    let last;
    for (let i = 0; i < 5; i++) {
      last = await fetch(base + "/ping");
      codes.push(last.status);
    }
    assert.deepEqual(codes, [200, 200, 200, 429, 429]);
    assert.equal(last.headers.get("x-content-type-options"), "nosniff");
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
