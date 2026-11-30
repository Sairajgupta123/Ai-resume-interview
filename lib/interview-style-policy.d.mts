export type InterviewStyleKey = "friendly" | "professional" | "pressure" | "skeptical" | "rapid" | "unexpected";
export const DEFAULT_INTERVIEW_STYLE: InterviewStyleKey;
export const INTERVIEW_STYLES: Record<InterviewStyleKey, { label: string; description: string; instruction: string }>;
export const INTERVIEW_STYLE_KEYS: InterviewStyleKey[];
export function normalizeInterviewStyle(value: unknown): InterviewStyleKey;
export function isValidInterviewStyle(value: unknown): value is InterviewStyleKey;
export function buildStyleGuidance(style: unknown): string;
