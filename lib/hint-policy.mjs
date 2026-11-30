// Progressive "Help me answer" hints. Hints never reveal a full answer, and every
// hint used lowers the final score by a fixed, documented amount so hint usage
// cannot inflate an interview result.
export const MAX_HINT_LEVEL = 3;
export const MAX_HINTS_PER_INTERVIEW = 8;
// Points deducted from the overall score, per hint level used.
export const HINT_LEVEL_PENALTY = { 1: 1, 2: 2, 3: 3 };
export const MAX_HINT_PENALTY = 15;

export function nextHintLevel(usedLevels) {
  const used = Array.isArray(usedLevels) ? usedLevels.filter(level => Number.isInteger(level)) : [];
  const highest = used.length ? Math.max(...used) : 0;
  return highest >= MAX_HINT_LEVEL ? null : highest + 1;
}

export function canRequestHint({ totalHintsUsed, usedLevelsForQuestion }) {
  if (!Number.isInteger(totalHintsUsed) || totalHintsUsed >= MAX_HINTS_PER_INTERVIEW) {
    return { allowed: false, reason: "interview_hint_limit" };
  }
  const level = nextHintLevel(usedLevelsForQuestion);
  if (level === null) return { allowed: false, reason: "question_hint_limit" };
  return { allowed: true, level };
}

// One penalty per hint row actually delivered (each level counted once).
export function calculateHintPenalty(hints) {
  if (!Array.isArray(hints)) return 0;
  const seen = new Set();
  let total = 0;
  for (const hint of hints) {
    if (!hint || !Number.isInteger(hint.level) || !(hint.level in HINT_LEVEL_PENALTY)) continue;
    const key = `${hint.questionId}:${hint.level}`;
    if (seen.has(key)) continue;
    seen.add(key);
    total += HINT_LEVEL_PENALTY[hint.level];
  }
  return Math.min(MAX_HINT_PENALTY, total);
}

export function applyHintPenalty(score, penalty) {
  if (!Number.isInteger(score)) return 0;
  const safePenalty = Number.isFinite(penalty) ? Math.max(0, Math.min(MAX_HINT_PENALTY, Math.round(penalty))) : 0;
  return Math.max(0, Math.min(100, score - safePenalty));
}

// Per-question summary for the report (question text is supplied by the caller).
export function summarizeHintUsage(hints) {
  const byQuestion = new Map();
  for (const hint of Array.isArray(hints) ? hints : []) {
    if (!hint || !Number.isInteger(hint.level)) continue;
    const entry = byQuestion.get(hint.questionId) || { questionId: hint.questionId, highestLevel: 0, hintsUsed: 0 };
    entry.highestLevel = Math.max(entry.highestLevel, hint.level);
    entry.hintsUsed += 1;
    byQuestion.set(hint.questionId, entry);
  }
  return [...byQuestion.values()];
}

const LEVEL_INSTRUCTIONS = {
  1: "Level 1 (conceptual clue): name the underlying concept or area the question is testing in one or two sentences. Do NOT give the answer, definitions or steps.",
  2: "Level 2 (direction/example): give a relevant example or point the candidate to the right direction, e.g. a related scenario or the key trade-off to think about. Still do NOT give the full answer.",
  3: "Level 3 (answer structure): give a suggested structure for the answer as 3-4 short bullet prompts the candidate should fill in themselves (e.g. definition, example, trade-off). Do NOT write the answer content for them."
};

export function buildHintInstruction(level) {
  return LEVEL_INSTRUCTIONS[level] || LEVEL_INSTRUCTIONS[1];
}
