/**
 * Very small in-memory rate limiter, keyed by install ID (or IP).
 * Each serverless instance keeps its own counts and they reset on cold start,
 * so this only stops runaway loops and casual abuse. Good enough for a demo.
 */
const WINDOW_MS = 10 * 60 * 1000;
const hits = new Map<string, number[]>();

export function isRateLimited(key: string): boolean {
  const limit = Number(process.env.RATE_LIMIT_PER_10_MIN || 40);
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);

  // Keep the map from growing forever on a warm instance.
  if (hits.size > 5000) {
    for (const [k, times] of hits) {
      if (times.every((t) => now - t >= WINDOW_MS)) hits.delete(k);
    }
  }
  return recent.length > limit;
}
