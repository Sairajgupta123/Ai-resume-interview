import test from "node:test";
import assert from "node:assert/strict";
import { calculateJobReadiness } from "../lib/candidate-memory-policy.mjs";

const full = scores => scores.map(overallScore => ({ overallScore, isPractice: false }));
const topic = (name, latestScore) => ({ name, latestScore });

test("no score until two full interviews exist", () => {
  const none = calculateJobReadiness(full([80]), { topics: [], weakTopics: [] });
  assert.equal(none.ready, false);
  assert.equal(none.needed, 1);
});

test("practice sessions do not count towards readiness", () => {
  const result = calculateJobReadiness([...full([70]), { overallScore: 95, isPractice: true }, { overallScore: 95, isPractice: true }], { topics: [] });
  assert.equal(result.ready, false);
});

test("strong, improving candidate is job ready with medium confidence", () => {
  const result = calculateJobReadiness(full([70, 82, 88]), { topics: [topic("A", 90), topic("B", 85)], weakTopics: [] });
  assert.equal(result.ready, true);
  assert.equal(result.band, "Job ready");
  assert.equal(result.confidence, "medium");
  assert.ok(result.score >= 80 && result.score <= 100);
});

test("weak topics lower coverage and are listed as focus areas", () => {
  const weak = [topic("SQL", 40), topic("Testing", 50)];
  const result = calculateJobReadiness(full([60, 62]), { topics: [...weak, topic("API", 80)], weakTopics: weak });
  assert.equal(result.components.skillCoverage, 33);
  assert.deepEqual(result.focusAreas, ["SQL", "Testing"]);
  assert.notEqual(result.band, "Job ready");
});

test("score stays within 0-100 and ignores invalid scores", () => {
  const result = calculateJobReadiness([{ overallScore: 100 }, { overallScore: 100 }, { overallScore: "x" }, null], { topics: [topic("A", 100)] });
  assert.ok(result.score <= 100 && result.score >= 0);
  assert.equal(result.fullInterviews, 2);
});
