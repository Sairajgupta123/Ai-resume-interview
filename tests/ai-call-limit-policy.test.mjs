import test from "node:test";
import assert from "node:assert/strict";
import { createAiCallLimiter } from "../lib/ai-call-limit-policy.mjs";

test("allows calls up to the limit and then blocks with a retry time", () => {
  const limiter = createAiCallLimiter({ maxCalls: 3, windowMs: 60_000 });
  for (let i = 0; i < 3; i += 1) assert.equal(limiter.check("s1", 1000 + i).allowed, true);
  const blocked = limiter.check("s1", 5000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 56);
});
test("the window slides and sessions are independent", () => {
  const limiter = createAiCallLimiter({ maxCalls: 1, windowMs: 1000 });
  assert.equal(limiter.check("a", 0).allowed, true);
  assert.equal(limiter.check("a", 500).allowed, false);
  assert.equal(limiter.check("b", 500).allowed, true);
  assert.equal(limiter.check("a", 1001).allowed, true);
});
test("rejects empty keys and bounds memory", () => {
  const limiter = createAiCallLimiter({ maxCalls: 1, windowMs: 1000, maxKeys: 2 });
  assert.equal(limiter.check("", 0).allowed, false);
  limiter.check("k1", 0); limiter.check("k2", 0); limiter.check("k3", 0);
  assert.equal(limiter.check("k1", 10).allowed, true);
});
