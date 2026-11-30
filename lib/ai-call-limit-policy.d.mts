export function createAiCallLimiter(options: { maxCalls: number; windowMs: number; maxKeys?: number }): {
  check(key: string, nowMs?: number): { allowed: boolean; retryAfterSeconds: number };
};
