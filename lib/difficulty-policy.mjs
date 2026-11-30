import { assessAnswerDepth } from "./adaptive-interview-policy.mjs";

// Chooses the next question's difficulty from the candidate's last few answers.
// This is a prompt-selection heuristic that steers the interviewer; it is never
// used as a score or shown as a measure of the candidate's ability.
export const DIFFICULTY_WINDOW = 3;

export function assessDifficultyTrend(candidateAnswers) {
  const recent = (Array.isArray(candidateAnswers) ? candidateAnswers : [])
    .filter(answer => typeof answer === "string")
    .slice(-DIFFICULTY_WINDOW)
    .map(assessAnswerDepth);
  if (recent.length === 0) return { trend: "start", answersConsidered: 0 };
  const clarify = recent.filter(depth => depth === "clarify").length;
  const deepen = recent.filter(depth => depth === "deepen").length;
  if (recent.length >= 2 && clarify === recent.length) return { trend: "easier", answersConsidered: recent.length };
  if (deepen >= 2 || (recent.length >= 2 && deepen >= 1 && clarify === 0)) return { trend: "harder", answersConsidered: recent.length };
  return { trend: "steady", answersConsidered: recent.length };
}

export function buildDifficultyGuidance(candidateAnswers) {
  const { trend } = assessDifficultyTrend(candidateAnswers);
  if (trend === "easier") {
    return "Difficulty: the candidate's last answers were brief or lacked concrete detail. Step back to a more fundamental question on the same topic, or ask for a simple concrete example, before increasing difficulty. Do not treat brevity as incompetence.";
  }
  if (trend === "harder") {
    return "Difficulty: the candidate has been giving detailed answers. Raise the difficulty: move to trade-offs, failure handling, scaling or edge cases. Test whether they understand the concept, not just a memorized definition (e.g. ask why, what would break, or a changed scenario).";
  }
  if (trend === "steady") {
    return "Difficulty: keep the current level. If the candidate repeated a textbook definition, ask one question that applies it to a concrete scenario to check real understanding.";
  }
  return "Difficulty: start at a moderate level appropriate to the job description.";
}
