export const DIFFICULTY_WINDOW: number;
export type DifficultyTrend = "start" | "easier" | "steady" | "harder";
export function assessDifficultyTrend(candidateAnswers: unknown): { trend: DifficultyTrend; answersConsidered: number };
export function buildDifficultyGuidance(candidateAnswers: unknown): string;
