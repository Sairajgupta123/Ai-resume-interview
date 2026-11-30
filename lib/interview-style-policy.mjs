// Interviewer styles. Each style changes the instructions the model receives
// (tone, question depth, pacing), not just a UI label.
export const DEFAULT_INTERVIEW_STYLE = "professional";

export const INTERVIEW_STYLES = {
  friendly: {
    label: "Friendly",
    description: "Supportive and encouraging. Good for learning and beginners.",
    instruction: "STYLE: Friendly coach. Be warm and encouraging. Acknowledge what was good in the answer in half a sentence, then ask one gentle follow-up. Break big questions into small steps. Never mock, rush or challenge the candidate; if an answer is weak, guide them with a simpler question."
  },
  professional: {
    label: "Professional",
    description: "Realistic corporate interview with balanced difficulty.",
    instruction: "STYLE: Professional interviewer. Use a formal, neutral, respectful tone like a real corporate interview. Balance difficulty, ask normal follow-ups and do not over-praise or pressure the candidate."
  },
  pressure: {
    label: "Pressure",
    description: "Demanding follow-ups and tighter expectations.",
    instruction: "STYLE: Pressure interview. Be direct and demanding but always professional and respectful. Ask harder follow-ups, probe edge cases and failure scenarios, and ask for precise answers. Interrupt vague answers with a sharper question. Do not give praise or hints. Keep questions short."
  },
  skeptical: {
    label: "Skeptical",
    description: "Challenges claims and asks you to justify decisions.",
    instruction: "STYLE: Skeptical interviewer. Politely doubt unsupported statements. When the candidate makes a claim, ask for a concrete example, evidence, numbers or the alternative they rejected. Ask them to justify decisions and assumptions. Stay professional; challenge claims, never the person."
  },
  rapid: {
    label: "Rapid-fire",
    description: "Short questions, short answers, fundamentals and quick thinking.",
    instruction: "STYLE: Rapid-fire. Ask very short, single-fact or single-concept questions (under 25 words) that can be answered in one or two sentences. Cover fundamentals quickly and move on at once after each answer with minimal commentary. Ask the candidate to keep answers brief."
  },
  unexpected: {
    label: "Unexpected",
    description: "Natural topic changes: technical, situational, behavioral and resume questions.",
    instruction: "STYLE: Unexpected-question mode. Change topic naturally between technical questions, situational scenarios, behavioral questions, resume-based questions and quick problem-solving prompts, like a real unpredictable interview. Every question must still be relevant to the target role and job description. Never ask random unrelated trivia."
  }
};

export const INTERVIEW_STYLE_KEYS = Object.keys(INTERVIEW_STYLES);

export function normalizeInterviewStyle(value) {
  return typeof value === "string" && Object.hasOwn(INTERVIEW_STYLES, value) ? value : DEFAULT_INTERVIEW_STYLE;
}

export function isValidInterviewStyle(value) {
  return typeof value === "string" && Object.hasOwn(INTERVIEW_STYLES, value);
}

export function buildStyleGuidance(style) {
  return INTERVIEW_STYLES[normalizeInterviewStyle(style)].instruction;
}

