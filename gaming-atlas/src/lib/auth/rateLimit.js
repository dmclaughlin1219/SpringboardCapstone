// Counts failed attempts per key (an IP address) in a sliding window kept in memory.
// Memory is enough for a single server; with several servers each would keep its own
// count, and a shared store such as Redis would be needed.
export function createAttemptLimiter({ maxAttempts, windowMs, now = Date.now }) {
  const failures = new Map(); // key -> timestamps of recent failures, oldest first

  function recent(key) {
    const cutoff = now() - windowMs;
    const kept = (failures.get(key) ?? []).filter((time) => time > cutoff);
    if (kept.length > 0) failures.set(key, kept);
    else failures.delete(key);
    return kept;
  }

  return {
    // { blocked: false } or { blocked: true, retryAfterSeconds } until the oldest
    // failure in the window ages out.
    check(key) {
      const times = recent(key);
      if (times.length < maxAttempts) return { blocked: false };
      const retryAfterMs = times[0] + windowMs - now();
      return { blocked: true, retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)) };
    },
    recordFailure(key) {
      const times = recent(key);
      times.push(now());
      failures.set(key, times);
    },
    clear() {
      failures.clear();
    },
  };
}

// Only failed logins count, and a success does not reset the count. Otherwise someone
// with one real account could log into it between guesses to keep resetting the counter.
export const loginLimiter = createAttemptLimiter({ maxAttempts: 10, windowMs: 15 * 60 * 1000 });

// Behind a hosting proxy (Render), the socket address is the proxy's, and the visitor's
// address arrives as the first entry of X-Forwarded-For. A client can put a fake value
// there, which would let it dodge this limit, but not get past bcrypt's slow comparisons.
export function clientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim();
  return first || req.socket?.remoteAddress || 'unknown';
}
