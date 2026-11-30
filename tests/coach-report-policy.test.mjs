import test from "node:test";
import assert from "node:assert/strict";
import { SCORING_METHOD, buildScoring, sanitizeCoachSections } from "../lib/coach-report-policy.mjs";

const answers = ["I built a REST API with Express and added retries using idempotency keys to avoid duplicates."];
const quote = "added retries using idempotency keys";

test("dimension scores require a verbatim candidate quote", () => {
  const { dimensions } = sanitizeCoachSections({ dimensions: [
    { name: "Technical Knowledge", score: 80, evidence: quote },
    { name: "Communication", score: 90, evidence: "something the candidate never said" },
    { name: "Technical Knowledge", score: 10, evidence: quote },
    { name: "Made Up Dimension", score: 50, evidence: quote },
    { name: "Relevance", score: 140, evidence: quote }
  ] }, answers);
  assert.deepEqual(dimensions.map(d => [d.name, d.score]), [["Technical Knowledge", 80], ["Communication", null], ["Relevance", null]]);
  assert.equal(dimensions[1].evidence, "Insufficient evidence");
});
test("red flags without a real quote are dropped", () => {
  const { redFlags } = sanitizeCoachSections({ redFlags: [
    { type: "Vague answer", observation: "No detail.", evidence: quote },
    { type: "Vague answer", observation: "No detail.", evidence: "invented quote text" },
    { type: "Liar", observation: "x", evidence: quote }
  ] }, answers);
  assert.equal(redFlags.length, 1);
});
test("coaching, resume defense and plan items are validated individually", () => {
  const sections = sanitizeCoachSections({
    answerCoaching: [
      { question: "Q?", didWell: "Good.", missed: "Indexes.", improvedAnswer: "Model.", recommendedStructure: "STAR (Situation, Task, Action, Result)", structureIssues: ["Missing example", "bogus"] },
      { question: "Q2?", improvedAnswer: "no other fields" }
    ],
    resumeDefense: [{ claim: "MongoDB expert", status: "Weakly defended", note: "Practise indexing." }, { claim: "x", status: "nope", note: "n" }],
    improvementPlan: [
      { topic: "SQL joins", priority: "high", practice: "Do 10 join problems", estimatedMinutes: 90, relatedQuestions: ["a", "b", "c", "d"] },
      { topic: "x", priority: "urgent", practice: "y" }
    ]
  }, answers);
  assert.equal(sections.answerCoaching.length, 1);
  assert.deepEqual(sections.answerCoaching[0].structureIssues, ["Missing example"]);
  assert.equal(sections.resumeDefense.length, 1);
  assert.equal(sections.improvementPlan.length, 1);
  assert.equal(sections.improvementPlan[0].relatedQuestions.length, 3);
});
test("garbage input yields empty sections instead of throwing", () => {
  for (const raw of [null, undefined, "x", 5, [], { dimensions: "no", redFlags: {}, improvementPlan: 3 }]) {
    const s = sanitizeCoachSections(raw, answers);
    assert.deepEqual(Object.values(s).map(v => v.length), [0, 0, 0, 0, 0]);
  }
});
test("scoring applies the hint penalty and documents the method", () => {
  const scoring = buildScoring(78, 5);
  assert.equal(scoring.finalScore, 73);
  assert.equal(scoring.aiScore, 78);
  assert.equal(buildScoring(78, 0).finalScore, 78);
  assert.match(SCORING_METHOD, /hint/i);
});
