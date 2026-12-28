/**
 * Simple in-memory rate limiter for API routes.
 * Per-IP, sliding window. Sufficient for Vercel serverless (single instance).
 */

interface RateLimitConfig {
  windowMs: number;
  max: number;
}

const stores = new Map<string, Map<string, number[]>>();

export function rateLimit(name: string, config: RateLimitConfig) {
  if (!stores.has(name)) {
    stores.set(name, new Map());
  }
  const store = stores.get(name)!;

  return function isRateLimited(ip: string): boolean {
    const now = Date.now();
    const timestamps = store.get(ip) ?? [];
    const valid = timestamps.filter((t) => now - t < config.windowMs);
    store.set(ip, valid);

    // Probabilistic cleanup
    if (Math.random() < 0.01) {
      for (const [key, ts] of store) {
        const filtered = ts.filter((t) => now - t < config.windowMs);
        if (filtered.length === 0) store.delete(key);
        else store.set(key, filtered);
      }
    }

    if (valid.length >= config.max) return true;

    valid.push(now);
    store.set(ip, valid);
    return false;
  };
}
