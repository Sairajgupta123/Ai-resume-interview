import test from "node:test";
import assert from "node:assert/strict";
import { isValidPlanIndex, readPlanLength, summarizePlanProgress } from "../lib/plan-progress-policy.mjs";

test("only in-range integer indexes are valid", () => {
  assert.equal(isValidPlanIndex(0, 3), true);
  assert.equal(isValidPlanIndex(2, 3), true);
  for (const bad of [3, -1, 1.5, "1", null, undefined, NaN]) assert.equal(isValidPlanIndex(bad, 3), false);
  assert.equal(isValidPlanIndex(0, 0), false);
});

test("plan length is read safely from the saved report", () => {
  assert.equal(readPlanLength(JSON.stringify({ coach: { improvementPlan: [{}, {}] } })), 2);
  assert.equal(readPlanLength(JSON.stringify({ coach: { improvementPlan: new Array(25).fill({}) } })), 10);
  for (const bad of ["not json", "{}", null, JSON.stringify({ coach: { improvementPlan: "x" } })]) assert.equal(readPlanLength(bad), 0);
});

test("progress ignores duplicates and stale indexes", () => {
  const result = summarizePlanProgress([2, 0, 0, 7, -1, "x"], 3);
  assert.deepEqual(result, { done: [0, 2], completed: 2, total: 3, percent: 67 });
  assert.deepEqual(summarizePlanProgress([], 0), { done: [], completed: 0, total: 0, percent: 0 });
});
