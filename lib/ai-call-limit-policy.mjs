// Sliding-window limiter for AI-backed interview actions, keyed by interview
// session. It protects provider spend if an invitation link is abused.
// State is in memory per server instance; run a shared store (e.g. Redis) when
// deploying more than one instance.
export function createAiCallLimiter({ maxCalls, windowMs, maxKeys = 5000 }) {
  const calls = new Map();
  return {
    check(key, nowMs = Date.now()) {
      if (typeof key !== "string" || !key) return { allowed: false, retryAfterSeconds: Math.ceil(windowMs / 1000) };
      const recent = (calls.get(key) || []).filter(at => nowMs - at < windowMs);
      if (recent.length >= maxCalls) {
        calls.set(key, recent);
        return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + windowMs - nowMs) / 1000)) };
      }
      recent.push(nowMs);
      calls.delete(key);
      calls.set(key, recent);
      // Bound memory: drop the least recently used keys.
      while (calls.size > maxKeys) calls.delete(calls.keys().next().value);
      return { allowed: true, retryAfterSeconds: 0 };
    }
  };
}
