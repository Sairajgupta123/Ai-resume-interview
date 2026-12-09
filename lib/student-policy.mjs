import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { normalizeCandidateEmail } from "./candidate-memory-policy.mjs";

// Rules and report shaping for the student area. Everything here is pure: it takes
// the saved interview report and transcript and reshapes them for a student. It never
// re-scores anything, so the existing report logic stays the single source of truth.

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

export function normalizeStudentEmail(value) {
  return normalizeCandidateEmail(value);
}

export function validateStudentPassword(value) {
  if (typeof value !== "string") return { ok: false, error: "Enter a password." };
  if (value.length < MIN_PASSWORD_LENGTH) return { ok: false, error: `Use at least ${MIN_PASSWORD_LENGTH} characters for your password.` };
  if (value.length > MAX_PASSWORD_LENGTH) return { ok: false, error: "That password is too long." };
  return { ok: true };
}

export function cleanStudentName(value) {
  if (typeof value !== "string") return null;
  const name = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return name.length >= 1 && name.length <= 80 ? name : null;
}

// scrypt with a per-password random salt. Stored as "scrypt$<salt>$<hash>" (hex).
export function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(password, stored) {
  if (typeof password !== "string" || typeof stored !== "string") return false;
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// ---- Filler words (English + Hinglish) -------------------------------------------------

// "toh" and "matlab" are normal Hindi words; they count as fillers only because students
// lean on them while thinking. The report words this as a habit to watch, not a mistake.
const FILLER_WORDS = [
  "um+", "uh+", "erm", "you know", "i mean", "kind of", "sort of", "basically", "literally", "actually",
  "matlab", "toh", "yaani", "yani", "waise"
];
const FILLER_PATTERN = new RegExp(`(?<![\\p{L}\\p{N}])(?:${FILLER_WORDS.join("|")})(?![\\p{L}\\p{N}])`, "giu");

export function countWords(text) {
  return typeof text === "string" && text.trim() ? text.trim().split(/\s+/).length : 0;
}

/** @returns {{ total: number, byWord: Record<string, number> }} */
export function countFillerWords(text) {
  const byWord = {};
  let total = 0;
  if (typeof text === "string") {
    for (const match of text.matchAll(FILLER_PATTERN)) {
      const word = match[0].toLowerCase().replace(/(.)\1+$/u, "$1");
      byWord[word] = (byWord[word] || 0) + 1;
      total += 1;
    }
  }
  return { total, byWord };
}

export function fillerVerdict(per100Words, totalWords) {
  if (totalWords < 40) return { level: "unknown", text: "Too little speech to judge your filler words yet." };
  if (per100Words < 2) return { level: "good", text: "Very few filler words. Your answers sound clean." };
  if (per100Words < 5) return { level: "ok", text: "A few filler words. Normal, but try pausing silently instead." };
  return { level: "work", text: "Quite a lot of filler words. Pause for a second instead of saying them." };
}

export function answerLengthVerdict(averageWords, answerCount) {
  if (answerCount === 0) return { level: "unknown", text: "No answers to measure yet." };
  if (averageWords < 30) return { level: "work", text: "Your answers were short. Add one real example and the result." };
  if (averageWords > 250) return { level: "work", text: "Your answers were long. Lead with the main point, then one example." };
  return { level: "good", text: "Good answer length: enough detail without rambling." };
}

// ---- Transcript pairing ---------------------------------------------------------------

// messages: chronological [{ role: "assistant" | "user", content }]. Each interviewer
// message that is followed by candidate speech becomes one question/answer pair.
export function pairQuestionsAndAnswers(messages) {
  const pairs = [];
  let current = null;
  for (const message of Array.isArray(messages) ? messages : []) {
    if (!message || typeof message.content !== "string") continue;
    if (message.role === "assistant") {
      current = { question: message.content.trim(), answerParts: [] };
      pairs.push(current);
    } else if (message.role === "user" && current) {
      current.answerParts.push(message.content.trim());
    }
  }
  return pairs
    .filter(pair => pair.answerParts.length > 0)
    .map(pair => ({ question: pair.question, answer: pair.answerParts.join(" ") }));
}

const tokens = text => new Set(String(text || "").toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);

function overlap(a, b) {
  const left = tokens(a);
  const right = tokens(b);
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return shared / Math.min(left.size, right.size);
}

// The model writes the question text in its coaching items itself, so it is matched to
// the real transcript question by word overlap. Each coaching item is used once.
export function matchCoaching(pairs, coachingItems) {
  const items = Array.isArray(coachingItems) ? coachingItems : [];
  const used = new Set();
  return pairs.map(pair => {
    let bestIndex = -1;
    let best = 0.5;
    items.forEach((item, index) => {
      if (used.has(index)) return;
      const score = overlap(pair.question, item?.question);
      if (score > best) { best = score; bestIndex = index; }
    });
    if (bestIndex === -1) return null;
    used.add(bestIndex);
    return items[bestIndex];
  });
}

// ---- Report view-model ----------------------------------------------------------------

const asArray = value => (Array.isArray(value) ? value : []);
const text = value => (typeof value === "string" ? value : "");
const int = value => (Number.isInteger(value) ? value : null);

export function scoreBand(score) {
  if (!Number.isInteger(score)) return { key: "unknown", label: "Not scored" };
  if (score >= 80) return { key: "strong", label: "Strong" };
  if (score >= 60) return { key: "good", label: "Good progress" };
  if (score >= 40) return { key: "developing", label: "Developing" };
  return { key: "early", label: "Needs practice" };
}

const RESUME_GROUPS = [
  ["Well defended", "explained"],
  ["Partially defended", "partly"],
  ["Weakly defended", "notExplained"],
  ["Not tested", "notTested"]
];

/**
 * @param report the saved report JSON (the same object the existing coach report renders)
 * @param messages chronological transcript of the interview
 */
export function buildStudentReport(report, messages) {
  const data = report && typeof report === "object" ? report : {};
  const coach = data.coach && typeof data.coach === "object" ? data.coach : {};
  const scoring = data.scoring && typeof data.scoring === "object" ? data.scoring : null;
  const pairs = pairQuestionsAndAnswers(messages);
  const answers = pairs.map(pair => pair.answer);

  // Communication numbers come straight from what the student actually said.
  const perAnswer = pairs.map(pair => ({ words: countWords(pair.answer), fillers: countFillerWords(pair.answer) }));
  const totalWords = perAnswer.reduce((sum, item) => sum + item.words, 0);
  const byWord = {};
  let fillerTotal = 0;
  for (const item of perAnswer) {
    fillerTotal += item.fillers.total;
    for (const [word, count] of Object.entries(item.fillers.byWord)) byWord[word] = (byWord[word] || 0) + count;
  }
  const per100 = totalWords > 0 ? Math.round((fillerTotal / totalWords) * 1000) / 10 : 0;
  const averageWords = pairs.length ? Math.round(totalWords / pairs.length) : 0;

  const dimensions = asArray(coach.dimensions).map(item => ({
    name: text(item?.name),
    score: int(item?.score),
    evidence: text(item?.evidence),
    note: text(item?.note)
  })).filter(item => item.name);
  const dimension = name => dimensions.find(item => item.name === name) || null;
  const communication = dimension("Communication");
  const clarity = dimension("Answer Structure") || communication;

  const coaching = matchCoaching(pairs, coach.answerCoaching);
  const questions = pairs.map((pair, index) => {
    const item = coaching[index];
    return {
      number: index + 1,
      question: pair.question,
      answer: pair.answer,
      words: perAnswer[index].words,
      fillers: perAnswer[index].fillers.total,
      didWell: text(item?.didWell),
      missed: text(item?.missed),
      whyItMatters: text(item?.whyItMatters),
      improvedAnswer: text(item?.improvedAnswer),
      structure: text(item?.recommendedStructure),
      structureIssues: asArray(item?.structureIssues).map(text).filter(Boolean),
      hasCoaching: Boolean(item)
    };
  });

  const resumeCheck = { explained: [], partly: [], notExplained: [], notTested: [] };
  for (const item of asArray(coach.resumeDefense)) {
    const group = RESUME_GROUPS.find(([status]) => status === item?.status)?.[1];
    if (group && text(item.claim)) resumeCheck[group].push({ claim: text(item.claim), note: text(item.note) });
  }

  const improvements = asArray(coach.improvementPlan).map(item => ({
    topic: text(item?.topic),
    priority: text(item?.priority),
    practice: text(item?.practice),
    minutes: int(item?.estimatedMinutes),
    relatedQuestions: asArray(item?.relatedQuestions).map(text).filter(Boolean),
    reassessment: text(item?.reassessment)
  })).filter(item => item.topic);

  const overallScore = int(data.overallScore);
  return {
    overall: {
      score: overallScore,
      band: scoreBand(overallScore),
      aiScore: scoring ? int(scoring.aiScore) : overallScore,
      hintPenalty: scoring ? int(scoring.hintPenalty) ?? 0 : 0,
      summary: text(data.summary)
    },
    communication: {
      communication,
      clarity,
      fillers: { total: fillerTotal, per100, byWord, verdict: fillerVerdict(per100, totalWords) },
      answerLength: { averageWords, answers: pairs.length, verdict: answerLengthVerdict(averageWords, pairs.length) }
    },
    strengths: asArray(data.strengths).map(text).filter(Boolean).slice(0, 3),
    weaknesses: asArray(data.improvementAreas).map(text).filter(Boolean).slice(0, 3),
    improvements,
    questions,
    resumeCheck,
    // Everything a score can be clicked to explain: the exact words from the student's answers.
    scoreEvidence: {
      dimensions,
      skills: asArray(data.skills).map(item => ({ skill: text(item?.skill), rating: text(item?.rating), evidence: text(item?.evidence) })).filter(item => item.skill)
    },
    answers
  };
}

// A student only types the role. The interviewer still needs a job description, so one is
// built from the role unless the student pasted a real one.
export function buildStudentJobDescription(role, pasted) {
  const base = `Role: ${role}.\nThis is a self-practice interview for a student applying for a ${role} position. Cover the core technical knowledge, practical problem solving and communication skills employers expect for this role, and check the experience claimed on the resume.`;
  const extra = typeof pasted === "string" ? pasted.trim() : "";
  return extra ? `${base}\n\nJob description provided by the student:\n${extra}` : base;
}
