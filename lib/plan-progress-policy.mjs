// Completion tracking for improvement-plan items. Plan items live inside the
// saved report and are identified by their position, so the report is never
// rewritten; only the set of completed positions is stored.
export const MAX_PLAN_ITEMS = 10;

export function isValidPlanIndex(index, planLength) {
  return Number.isInteger(index) && index >= 0 && Number.isInteger(planLength) && index < Math.min(planLength, MAX_PLAN_ITEMS);
}

export function readPlanLength(reportJson) {
  if (typeof reportJson !== "string") return 0;
  try {
    const plan = JSON.parse(reportJson)?.coach?.improvementPlan;
    return Array.isArray(plan) ? Math.min(plan.length, MAX_PLAN_ITEMS) : 0;
  } catch {
    return 0;
  }
}

// completedIndices may contain stale or duplicate values; only valid ones count.
export function summarizePlanProgress(completedIndices, planLength) {
  const done = [...new Set((Array.isArray(completedIndices) ? completedIndices : []).filter(index => isValidPlanIndex(index, planLength)))].sort((a, b) => a - b);
  const total = Math.min(Math.max(0, Number.isInteger(planLength) ? planLength : 0), MAX_PLAN_ITEMS);
  return { done, completed: done.length, total, percent: total ? Math.round((done.length / total) * 100) : 0 };
}
