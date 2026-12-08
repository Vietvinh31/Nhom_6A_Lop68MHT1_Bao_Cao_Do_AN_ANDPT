import type { Request } from 'express';
import { ipKeyGenerator, rateLimit, type Options } from 'express-rate-limit';

// Local deployment intentionally limits the direct peer (the Next proxy or
// API client). Forwarded headers are untrusted and cannot select another bucket.
// Multi-user hosting needs a separately verified trusted-proxy configuration.
export function socketRateLimitKey(req: Request) {
  return ipKeyGenerator(req.socket.remoteAddress || 'unknown');
}
export function socketRateLimit(options: Partial<Options>) {
  return rateLimit({ ...options, keyGenerator: socketRateLimitKey });
}
