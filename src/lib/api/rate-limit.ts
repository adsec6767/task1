type Bucket = { count: number; reset: number };

const buckets = new Map<string, Bucket>();

/**
 * Lightweight in-memory limiter for local/single-instance use.
 * Production multi-instance deployments should use Upstash Redis or a DB-backed
 * limiter; this is intentionally a safety net, not a distributed guarantee.
 */
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { count: 0, reset: now + windowMs };
  if (now > bucket.reset) {
    bucket.count = 0;
    bucket.reset = now + windowMs;
  }
  bucket.count += 1;
  buckets.set(key, bucket);
  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (now > b.reset) buckets.delete(k);
  }
  return bucket.count <= limit;
}

export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}
