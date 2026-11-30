export const LONG_PAUSE_SECONDS: number;
export const VERY_SHORT_WORDS: number;
export const VERY_LONG_WORDS: number;
export const FILLER_MIN_COUNT: number;
export const FILLER_MIN_RATIO: number;
export type TimelineFlag = "very_short" | "very_long" | "long_pause" | "filler_heavy";
export const TIMELINE_FLAG_LABELS: Record<TimelineFlag, string>;
export type TimelineEntry = {
  questionId: string | null;
  question: string;
  answerPreview: string;
  offsetSeconds: number | null;
  responseSeconds: number | null;
  wordCount: number;
  fillerCount: number;
  flags: TimelineFlag[];
};
export function countWords(text: unknown): number;
export function countFillers(text: unknown): number;
export function buildAnswerTimeline(
  messages: Array<{ id?: string; role: string; content: string; createdAt: Date | string }>,
  startedAt: Date | string | null | undefined
): TimelineEntry[];
