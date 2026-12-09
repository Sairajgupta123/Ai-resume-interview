export const MIN_PASSWORD_LENGTH: number;
export const MAX_PASSWORD_LENGTH: number;
export function normalizeStudentEmail(value: unknown): string | null;
export function validateStudentPassword(value: unknown): { ok: true } | { ok: false; error: string };
export function cleanStudentName(value: unknown): string | null;
export function hashPassword(password: string): string;
export function verifyPassword(password: unknown, stored: unknown): boolean;
export function countWords(text: unknown): number;
export function countFillerWords(text: unknown): { total: number; byWord: Record<string, number> };
export type Verdict = { level: "good" | "ok" | "work" | "unknown"; text: string };
export function fillerVerdict(per100Words: number, totalWords: number): Verdict;
export function answerLengthVerdict(averageWords: number, answerCount: number): Verdict;
export function pairQuestionsAndAnswers(messages: unknown): Array<{ question: string; answer: string }>;
export function matchCoaching<T>(pairs: Array<{ question: string; answer: string }>, coachingItems: T[] | unknown): Array<T | null>;
export function scoreBand(score: unknown): { key: "strong" | "good" | "developing" | "early" | "unknown"; label: string };

export type Dimension = { name: string; score: number | null; evidence: string; note: string };
export type StudentReport = {
  overall: { score: number | null; band: { key: string; label: string }; aiScore: number | null; hintPenalty: number; summary: string };
  communication: {
    communication: Dimension | null;
    clarity: Dimension | null;
    fillers: { total: number; per100: number; byWord: Record<string, number>; verdict: Verdict };
    answerLength: { averageWords: number; answers: number; verdict: Verdict };
  };
  strengths: string[];
  weaknesses: string[];
  improvements: Array<{ topic: string; priority: string; practice: string; minutes: number | null; relatedQuestions: string[]; reassessment: string }>;
  questions: Array<{
    number: number; question: string; answer: string; words: number; fillers: number;
    didWell: string; missed: string; whyItMatters: string; improvedAnswer: string;
    structure: string; structureIssues: string[]; hasCoaching: boolean;
  }>;
  resumeCheck: Record<"explained" | "partly" | "notExplained" | "notTested", Array<{ claim: string; note: string }>>;
  scoreEvidence: { dimensions: Dimension[]; skills: Array<{ skill: string; rating: string; evidence: string }> };
  answers: string[];
};
export function buildStudentJobDescription(role: string, pasted?: unknown): string;
export function buildStudentReport(report: unknown, messages: unknown): StudentReport;
