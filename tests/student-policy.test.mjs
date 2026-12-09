import test from "node:test";
import assert from "node:assert/strict";
import {
  buildStudentReport, countFillerWords, hashPassword, matchCoaching, pairQuestionsAndAnswers, validateStudentPassword, verifyPassword
} from "../lib/student-policy.mjs";

test("passwords are hashed with a salt and verified", () => {
  const first = hashPassword("correct horse");
  assert.notEqual(first, hashPassword("correct horse"));
  assert.ok(verifyPassword("correct horse", first));
  assert.ok(!verifyPassword("wrong horse", first));
  assert.ok(!verifyPassword("x", "garbage"));
  assert.equal(validateStudentPassword("short").ok, false);
  assert.equal(validateStudentPassword("long enough").ok, true);
});

test("counts English and Hinglish filler words as whole words", () => {
  const { total, byWord } = countFillerWords("Toh matlab, actually I used React. Basically matlab it is fast, um, you know");
  assert.equal(total, 7);
  assert.equal(byWord.matlab, 2);
  assert.equal(byWord.toh, 1);
  assert.equal(countFillerWords("Actuality and matlabi are different words").total, 0);
  assert.equal(countFillerWords(undefined).total, 0);
});

test("pairs each question with the answer that followed it", () => {
  const pairs = pairQuestionsAndAnswers([
    { role: "assistant", content: "Tell me about yourself?" },
    { role: "user", content: "I build apps." },
    { role: "user", content: "In React." },
    { role: "assistant", content: "Any questions unanswered?" }
  ]);
  assert.deepEqual(pairs, [{ question: "Tell me about yourself?", answer: "I build apps. In React." }]);
});

test("matches coaching items to transcript questions once each", () => {
  const pairs = [{ question: "How did you design the database schema for orders?", answer: "a" }, { question: "What is caching?", answer: "b" }];
  const items = [{ question: "What is caching and why use it?" }, { question: "How did you design your orders database schema?" }];
  const matched = matchCoaching(pairs, items);
  assert.equal(matched[0], items[1]);
  assert.equal(matched[1], items[0]);
  assert.equal(matchCoaching([{ question: "Unrelated zebra topic", answer: "" }], items)[0], null);
});

test("builds a student report from a saved report and transcript", () => {
  const report = {
    overallScore: 72, summary: "Solid.", strengths: ["a", "b", "c", "d"], improvementAreas: ["x"],
    skills: [{ skill: "React", rating: "Good", evidence: "I built it in React" }],
    scoring: { aiScore: 75, hintPenalty: 3, finalScore: 72 },
    coach: {
      dimensions: [{ name: "Communication", score: 70, evidence: "I built it in React", note: "clear" }, { name: "Answer Structure", score: 55, evidence: "I built it in React", note: "" }],
      answerCoaching: [{ question: "Tell me about your React project", didWell: "w", missed: "m", improvedAnswer: "better" }],
      resumeDefense: [{ claim: "Led a team", status: "Weakly defended", note: "n" }, { claim: "React app", status: "Well defended", note: "ok" }],
      improvementPlan: [{ topic: "Databases", priority: "high", practice: "Do joins", estimatedMinutes: 30, relatedQuestions: ["q1"] }]
    }
  };
  const messages = [
    { role: "assistant", content: "Tell me about your React project?" },
    { role: "user", content: "Toh matlab I built it in React and it was fast and I shipped it to forty users." }
  ];
  const view = buildStudentReport(report, messages);
  assert.equal(view.overall.score, 72);
  assert.equal(view.overall.hintPenalty, 3);
  assert.equal(view.strengths.length, 3);
  assert.equal(view.communication.clarity.name, "Answer Structure");
  assert.equal(view.communication.fillers.total, 2);
  assert.equal(view.questions[0].answer.startsWith("Toh matlab"), true);
  assert.equal(view.questions[0].improvedAnswer, "better");
  assert.equal(view.resumeCheck.notExplained[0].claim, "Led a team");
  assert.equal(view.resumeCheck.explained.length, 1);
  assert.equal(view.improvements[0].minutes, 30);
});

test("tolerates a report with no coaching sections", () => {
  const view = buildStudentReport({ overallScore: 40 }, []);
  assert.equal(view.questions.length, 0);
  assert.equal(view.overall.band.key, "developing");
  assert.equal(view.communication.answerLength.verdict.level, "unknown");
});
