import test from "node:test";
import assert from "node:assert/strict";
import { MAX_HINTS_PER_INTERVIEW, MAX_HINT_PENALTY, applyHintPenalty, buildHintInstruction, calculateHintPenalty, canRequestHint, nextHintLevel, summarizeHintUsage } from "../lib/hint-policy.mjs";

test("hints progress 1, 2, 3 and then stop", () => {
  assert.equal(nextHintLevel([]), 1);
  assert.equal(nextHintLevel([1]), 2);
  assert.equal(nextHintLevel([1, 2]), 3);
  assert.equal(nextHintLevel([1, 2, 3]), null);
});
test("per-question and per-interview limits are enforced", () => {
  assert.deepEqual(canRequestHint({ totalHintsUsed: 0, usedLevelsForQuestion: [] }), { allowed: true, level: 1 });
  assert.equal(canRequestHint({ totalHintsUsed: 3, usedLevelsForQuestion: [1, 2, 3] }).reason, "question_hint_limit");
  assert.equal(canRequestHint({ totalHintsUsed: MAX_HINTS_PER_INTERVIEW, usedLevelsForQuestion: [] }).reason, "interview_hint_limit");
});
test("penalty counts each delivered level once and is capped", () => {
  assert.equal(calculateHintPenalty([]), 0);
  assert.equal(calculateHintPenalty([{ questionId: "a", level: 1 }, { questionId: "a", level: 1 }]), 1);
  assert.equal(calculateHintPenalty([{ questionId: "a", level: 1 }, { questionId: "a", level: 2 }, { questionId: "a", level: 3 }]), 6);
  const many = Array.from({ length: 20 }, (_, i) => ({ questionId: String(i), level: 3 }));
  assert.equal(calculateHintPenalty(many), MAX_HINT_PENALTY);
  assert.equal(calculateHintPenalty("x"), 0);
});
test("applying a penalty never inflates and stays within 0-100", () => {
  assert.equal(applyHintPenalty(80, 6), 74);
  assert.equal(applyHintPenalty(3, 15), 0);
  assert.equal(applyHintPenalty(80, -50), 80);
  assert.equal(applyHintPenalty(80, Number.NaN), 80);
  assert.equal(applyHintPenalty(1.5, 3), 0);
});
test("usage summary groups by question; instructions forbid full answers", () => {
  const summary = summarizeHintUsage([{ questionId: "q1", level: 1 }, { questionId: "q1", level: 2 }, { questionId: "q2", level: 1 }]);
  assert.deepEqual(summary, [{ questionId: "q1", highestLevel: 2, hintsUsed: 2 }, { questionId: "q2", highestLevel: 1, hintsUsed: 1 }]);
  assert.match(buildHintInstruction(1), /Do NOT give the answer/);
  assert.match(buildHintInstruction(3), /Do NOT write the answer/);
});
