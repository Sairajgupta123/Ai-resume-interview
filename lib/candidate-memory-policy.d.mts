export const WEAK_SCORE_BELOW: number;
export const STRONG_SCORE_AT_LEAST: number;
export const TREND_DELTA: number;
export const MAX_PRACTICE_PER_DAY: number;
export const MAX_PRACTICE_TOPICS: number;
export const SKILL_RATING_SCORES: Record<string, number>;
export type TopicRow = { kind: "skill" | "dimension"; name: string; score: number };
export type TopicSummary = {
  kind: string; name: string; attempts: number; firstScore: number; latestScore: number;
  averageScore: number; trend: "new" | "improving" | "steady" | "declining"; repeatedWeak: boolean;
};
export type HistorySummary = { topics: TopicSummary[]; weakTopics: TopicSummary[]; strongTopics: TopicSummary[]; repeatedWeak: TopicSummary[] };
export type LevelInfo = { level: number; name: string; focus: string; recommendedStyle: string; nextLevel: { level: number; name: string; requirement: string | null } | null };
export const LEVELS: Array<{ level: number; name: string; focus: string; recommendedStyle: string }>;
export function normalizeCandidateEmail(value: unknown): string | null;
export function sanitizeTopic(value: unknown): string | null;
export function buildTopicRows(report: unknown): TopicRow[];
export function summarizeTopicHistory(results: unknown): HistorySummary;
export function calculateLevel(completedScores: unknown): LevelInfo;
export function calculateAchievements(completedScores: unknown, summary: HistorySummary | null | undefined): Array<{ id: string; title: string; earned: boolean; rule: string }>;
export function pickPracticeTopics(summary: HistorySummary | null | undefined, mode: unknown, customSkill?: unknown): { ok: true; topics: string[] } | { ok: false; reason: "invalid_custom_skill" | "unknown_mode" | "no_weak_topics" };
export function canCreatePractice(practiceCreatedInLast24h: number): boolean;
export function buildMemoryGuidance(input: { summary?: HistorySummary | null; level?: { name: string } | null; previousQuestions?: unknown; practiceFocus?: unknown }): string;
export const READINESS_MIN_FULL_INTERVIEWS: number;
export type JobReadiness =
  | { ready: false; fullInterviews: number; needed: number; message: string }
  | {
      ready: true; score: number; band: "Job ready" | "Almost ready" | "Building" | "Early stage";
      confidence: "low" | "medium" | "high"; fullInterviews: number;
      components: { performance: number; skillCoverage: number; momentum: number };
      focusAreas: string[];
    };
export function calculateJobReadiness(interviews: unknown, summary: HistorySummary | null | undefined): JobReadiness;
