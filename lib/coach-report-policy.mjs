import { isVerifiableEvidenceQuote } from "./interview-policy.mjs";
import { applyHintPenalty } from "./hint-policy.mjs";

// The coach sections are an optional enrichment of the core report. Each item is
// validated on its own and invalid items are dropped, so a malformed coaching
// section never causes the whole (already validated) report to fail.

export const DIMENSION_NAMES = [
  "Technical Knowledge", "Problem Solving", "Communication", "Answer Structure", "Relevance",
  "Depth of Understanding", "Resume Defense", "Job Role Alignment", "Behavioral Competency"
];
export const ANSWER_STRUCTURES = [
  "Definition → Explanation → Example → Trade-off",
  "STAR (Situation, Task, Action, Result)",
  "Problem → Architecture → Technology → Implementation → Challenges → Results",
  "Direct answer → Reason → Example"
];
export const STRUCTURE_ISSUES = [
  "Missing introduction", "Unclear explanation", "Missing example", "Missing result or outcome",
  "Repetition", "Too many unnecessary details", "Weak logical flow", "Weak conclusion",
  "Did not explain why a choice was made"
];
export const RED_FLAG_TYPES = [
  "Unsupported claim", "Contradictory statement", "Vague answer", "Did not answer the question",
  "Possibly memorized definition", "Weak technical explanation", "Lack of practical example"
];
export const RESUME_DEFENSE_STATUSES = ["Well defended", "Partially defended", "Weakly defended", "Not tested"];
export const PRIORITIES = ["high", "medium", "low"];

export const SCORING_METHOD = "The overall score is the model's holistic 0-100 assessment of demonstrated job-related competence, judged only from the candidate's answers against the role's requirements. Each dimension score and red flag must cite a verbatim quote from the candidate's answers; a dimension without a supporting quote is reported as 'Insufficient evidence' instead of a number. Every hint used deducts a fixed number of points (level 1: 1, level 2: 2, level 3: 3, capped at 15), so hints cannot inflate the result. The recommendation is derived from the final score and the share of assessed skills that have supporting evidence.";

const text = (value, max) => typeof value === "string" && value.trim() && value.trim().length <= max ? value.trim() : null;
const list = (value, max, itemMax) => Array.isArray(value)
  ? value.slice(0, max).map(item => text(item, itemMax)).filter(Boolean)
  : [];
const oneOf = (value, allowed) => typeof value === "string" && allowed.includes(value) ? value : null;
const asArray = value => (Array.isArray(value) ? value : []);

export function sanitizeCoachSections(raw, candidateAnswers) {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const answers = Array.isArray(candidateAnswers) ? candidateAnswers : [];

  const seenDimensions = new Set();
  const dimensions = asArray(source.dimensions).slice(0, 12).flatMap(item => {
    const name = oneOf(item?.name, DIMENSION_NAMES);
    if (!name || seenDimensions.has(name)) return [];
    seenDimensions.add(name);
    const quote = text(item.evidence, 1200);
    const supported = quote && isVerifiableEvidenceQuote(quote, answers);
    const score = Number.isInteger(item.score) && item.score >= 0 && item.score <= 100 ? item.score : null;
    if (!supported || score === null) return [{ name, score: null, evidence: "Insufficient evidence", note: null }];
    return [{ name, score, evidence: quote, note: text(item.note, 500) }];
  });

  const answerCoaching = asArray(source.answerCoaching).slice(0, 40).flatMap(item => {
    const question = text(item?.question, 1000);
    const missed = text(item?.missed, 1200);
    const improvedAnswer = text(item?.improvedAnswer, 2500);
    const didWell = text(item?.didWell, 1200);
    if (!question || !improvedAnswer || !didWell || !missed) return [];
    return [{
      question,
      didWell,
      missed,
      whyItMatters: text(item.whyItMatters, 1000),
      improvedAnswer,
      recommendedStructure: oneOf(item.recommendedStructure, ANSWER_STRUCTURES),
      structureIssues: asArray(item.structureIssues).map(issue => oneOf(issue, STRUCTURE_ISSUES)).filter(Boolean).slice(0, 5)
    }];
  });

  const redFlags = asArray(source.redFlags).slice(0, 12).flatMap(item => {
    const type = oneOf(item?.type, RED_FLAG_TYPES);
    const observation = text(item?.observation, 600);
    const evidence = text(item?.evidence, 1200);
    if (!type || !observation || !evidence || !isVerifiableEvidenceQuote(evidence, answers)) return [];
    return [{ type, observation, evidence, suggestion: text(item.suggestion, 600) }];
  });

  const resumeDefense = asArray(source.resumeDefense).slice(0, 15).flatMap(item => {
    const claim = text(item?.claim, 300);
    const status = oneOf(item?.status, RESUME_DEFENSE_STATUSES);
    const note = text(item?.note, 800);
    if (!claim || !status || !note) return [];
    return [{ claim, status, note }];
  });

  const improvementPlan = asArray(source.improvementPlan).slice(0, 10).flatMap(item => {
    const topic = text(item?.topic, 200);
    const practice = text(item?.practice, 900);
    const priority = oneOf(item?.priority, PRIORITIES);
    if (!topic || !practice || !priority) return [];
    const minutes = Number.isInteger(item.estimatedMinutes) && item.estimatedMinutes >= 5 && item.estimatedMinutes <= 1200 ? item.estimatedMinutes : null;
    return [{
      topic, priority, practice,
      estimatedMinutes: minutes,
      relatedQuestions: list(item.relatedQuestions, 3, 300),
      reassessment: text(item.reassessment, 400)
    }];
  });

  return { dimensions, answerCoaching, redFlags, resumeDefense, improvementPlan };
}

export function buildScoring(aiScore, hintPenalty) {
  const finalScore = applyHintPenalty(aiScore, hintPenalty);
  return { aiScore, hintPenalty, finalScore, method: SCORING_METHOD };
}
