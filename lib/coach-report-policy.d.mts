export const DIMENSION_NAMES: string[];
export const ANSWER_STRUCTURES: string[];
export const STRUCTURE_ISSUES: string[];
export const RED_FLAG_TYPES: string[];
export const RESUME_DEFENSE_STATUSES: string[];
export const PRIORITIES: string[];
export const SCORING_METHOD: string;
export type CoachSections = {
  dimensions: Array<{ name: string; score: number | null; evidence: string; note: string | null }>;
  answerCoaching: Array<{ question: string; didWell: string; missed: string; whyItMatters: string | null; improvedAnswer: string; recommendedStructure: string | null; structureIssues: string[] }>;
  redFlags: Array<{ type: string; observation: string; evidence: string; suggestion: string | null }>;
  resumeDefense: Array<{ claim: string; status: string; note: string }>;
  improvementPlan: Array<{ topic: string; priority: string; practice: string; estimatedMinutes: number | null; relatedQuestions: string[]; reassessment: string | null }>;
};
export function sanitizeCoachSections(raw: unknown, candidateAnswers: string[]): CoachSections;
export function buildScoring(aiScore: number, hintPenalty: number): { aiScore: number; hintPenalty: number; finalScore: number; method: string };
