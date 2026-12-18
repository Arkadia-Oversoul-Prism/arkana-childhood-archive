/**
 * In-memory abuse protection for the single shared family credential.
 *
 * This is deliberately process-local: there is no database, and the archive runs
 * as a small number of long-lived Node processes. It slows down online guessing
 * against the family phrase; it is not a substitute for a strong phrase.
 */

type Bucket = {
  failures: number[];
  blockedUntil: number;
};

export type RateLimitPolicy = {
  /** Failures allowed inside the window before the key is blocked. */
  maxFailures: number;
  windowMs: number;
  /** How long a key stays blocked once the limit is exceeded. */
  blockMs: number;
};

export const LOGIN_POLICY: RateLimitPolicy = {
  maxFailures: 5,
  windowMs: 15 * 60 * 1000,
  blockMs: 15 * 60 * 1000,
};

const MAX_TRACKED_KEYS = 10_000;
const buckets = new Map<string, Bucket>();

function prune(now: number) {
  if (buckets.size <= MAX_TRACKED_KEYS) return;
  for (const [key, bucket] of buckets) {
    const stale = bucket.blockedUntil < now && bucket.failures.every((t) => now - t > LOGIN_POLICY.windowMs);
    if (stale) buckets.delete(key);
  }
}

export type RateLimitState = {
  blocked: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export function inspectLimit(
  key: string,
  policy: RateLimitPolicy = LOGIN_POLICY,
  now: number = Date.now(),
): RateLimitState {
  const bucket = buckets.get(key);
  if (!bucket) return { blocked: false, remaining: policy.maxFailures, retryAfterSeconds: 0 };
  if (bucket.blockedUntil > now) {
    return {
      blocked: true,
      remaining: 0,
      retryAfterSeconds: Math.ceil((bucket.blockedUntil - now) / 1000),
    };
  }
  const recent = bucket.failures.filter((t) => now - t < policy.windowMs);
  return {
    blocked: false,
    remaining: Math.max(0, policy.maxFailures - recent.length),
    retryAfterSeconds: 0,
  };
}

export function registerFailure(
  key: string,
  policy: RateLimitPolicy = LOGIN_POLICY,
  now: number = Date.now(),
): RateLimitState {
  const bucket = buckets.get(key) ?? { failures: [], blockedUntil: 0 };
  bucket.failures = bucket.failures.filter((t) => now - t < policy.windowMs);
  bucket.failures.push(now);
  if (bucket.failures.length >= policy.maxFailures) {
    bucket.blockedUntil = now + policy.blockMs;
    bucket.failures = [];
  }
  buckets.set(key, bucket);
  prune(now);
  return inspectLimit(key, policy, now);
}

export function clearLimit(key: string) {
  buckets.delete(key);
}

/** Test helper: drop all tracked keys. */
export function resetLimits() {
  buckets.clear();
}
