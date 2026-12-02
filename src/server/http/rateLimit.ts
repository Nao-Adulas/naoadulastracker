import type { NextApiRequest, NextApiResponse } from 'next';

interface RateLimitOptions {
  limit: number;
  windowMs: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 5_000;

export function getClientIp(req: NextApiRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const first = raw?.split(',')[0]?.trim();
  return first || req.socket.remoteAddress || 'unknown';
}

function prune(now: number): void {
  buckets.forEach((bucket, key) => {
    if (bucket.resetAt <= now) buckets.delete(key);
  });
}

export function checkRateLimit(
  key: string,
  { limit, windowMs }: RateLimitOptions
): { ok: true } | { ok: false; retryAfter: number } {
  const now = Date.now();

  if (buckets.size > MAX_BUCKETS) prune(now);

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }

  if (bucket.count >= limit) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }

  bucket.count += 1;
  return { ok: true };
}

/**
 * Aplica rate limit por IP. Devolve `false` quando a resposta 429 já foi enviada.
 */
export function enforceRateLimit(
  req: NextApiRequest,
  res: NextApiResponse,
  name: string,
  options: RateLimitOptions
): boolean {
  const result = checkRateLimit(`${name}:${getClientIp(req)}`, options);

  if (!result.ok) {
    res.setHeader('Retry-After', String(result.retryAfter));
    res.status(429).json({
      error: 'Muitas requisições. Aguarde alguns instantes e tente novamente.',
    });
    return false;
  }

  return true;
}
