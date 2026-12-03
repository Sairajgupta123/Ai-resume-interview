export const MAX_PLAN_ITEMS: number;
export function isValidPlanIndex(index: unknown, planLength: number): boolean;
export function readPlanLength(reportJson: unknown): number;
export function summarizePlanProgress(completedIndices: unknown, planLength: number): { done: number[]; completed: number; total: number; percent: number };
