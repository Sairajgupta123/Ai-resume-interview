import test from "node:test";
import assert from "node:assert/strict";
import { buildAnswerTimeline, countFillers, countWords } from "../lib/answer-timeline-policy.mjs";

const t = s => new Date(Date.UTC(2026, 0, 1, 10, 0, s));

test("counts words and filler words", () => {
  assert.equal(countWords("  a b  c "), 3);
  assert.equal(countWords(""), 0);
  assert.equal(countFillers("Um, basically I uh used you know React"), 4);
  assert.equal(countFillers(5), 0);
});
test("builds answer entries with offsets, response time and flags", () => {
  const filler = "um basically uh you know I used um React and uh basically it was fine you know for the app we did";
  const timeline = buildAnswerTimeline([
    { id: "q1", role: "assistant", content: "Tell me about React?", createdAt: t(0) },
    { id: "a1", role: "user", content: "Fine.", createdAt: t(120) },
    { id: "q2", role: "assistant", content: "Why Redux?", createdAt: t(121) },
    { id: "a2", role: "user", content: filler, createdAt: t(150) }
  ], t(0));
  assert.equal(timeline.length, 2);
  assert.deepEqual(timeline[0].flags, ["very_short", "long_pause"]);
  assert.equal(timeline[0].offsetSeconds, 120);
  assert.equal(timeline[0].responseSeconds, 120);
  assert.equal(timeline[1].questionId, "q2");
  assert.ok(timeline[1].flags.includes("filler_heavy"));
});
test("ignores orphan answers and bad input and flags very long answers", () => {
  assert.deepEqual(buildAnswerTimeline(null, null), []);
  assert.deepEqual(buildAnswerTimeline([{ role: "user", content: "orphan answer text here", createdAt: t(1) }], t(0)), []);
  const long = Array.from({ length: 400 }, () => "word").join(" ");
  const [entry] = buildAnswerTimeline([
    { id: "q", role: "assistant", content: "Explain?", createdAt: t(0) },
    { id: "a", role: "user", content: long, createdAt: t(30) }
  ], null);
  assert.deepEqual(entry.flags, ["very_long"]);
  assert.equal(entry.offsetSeconds, null);
});
