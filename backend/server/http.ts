import crypto from 'node:crypto';
import type { ErrorRequestHandler, RequestHandler, Response } from 'express';

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export function securityHeaders(): RequestHandler {
  return (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-Request-Id', crypto.randomUUID());
    if (req.secure) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  };
}

/** Allow the separately hosted Vercel frontend to call this backend. */
export function corsHeaders(): RequestHandler {
  const configuredOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => {
      try {
        return new URL(origin.trim()).origin;
      } catch {
        return '';
      }
    })
    .filter(Boolean);
  const allowedOrigins = new Set([
    'https://digital-system-seven.vercel.app',
    'https://digital-system-9lj2iqzre-digital-system1.vercel.app',
    ...configuredOrigins,
  ]);

  return (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      res.setHeader('Access-Control-Max-Age', '600');
      res.vary('Origin');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message?: string;
}): RequestHandler {
  const buckets = new Map<string, RateLimitBucket>();
  const message = options.message ?? 'Too many requests. Please try again later.';

  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    if (bucket.count > options.maxRequests) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
      res.status(429).json({ error: message });
      return;
    }

    // Expire inactive keys and cap memory use in this single-process limiter.
    if (buckets.size > 10_000) {
      for (const [bucketKey, value] of buckets) {
        if (value.resetAt <= now) buckets.delete(bucketKey);
      }
      if (buckets.size > 10_000) buckets.clear();
    }
    next();
  };
}

function sendApiError(res: Response, status: number, message: string): void {
  res.status(status).json({ error: message });
}

export const apiNotFoundHandler: RequestHandler = (_req, res) => {
  sendApiError(res, 404, 'API endpoint not found.');
};

export const apiErrorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const candidate = error as { status?: unknown; statusCode?: unknown; type?: unknown; name?: unknown };
  const statusValue = Number(candidate?.statusCode ?? candidate?.status);
  const isMalformedJson = candidate?.type === 'entity.parse.failed' || candidate?.name === 'SyntaxError';
  const isTooLarge = candidate?.type === 'entity.too.large';
  const status = isMalformedJson ? 400 : isTooLarge ? 413 : statusValue >= 400 && statusValue < 500 ? statusValue : 500;
  const message = status === 400
    ? 'Request body contains invalid JSON.'
    : status === 413
      ? 'Request body is too large.'
      : status === 500
        ? 'An unexpected server error occurred.'
        : 'Request could not be processed.';

  if (status === 500) {
    const requestId = res.getHeader('X-Request-Id');
    console.error(JSON.stringify({
      event: 'api_error',
      requestId: typeof requestId === 'string' ? requestId : undefined,
      method: req.method,
      path: req.path,
      errorType: typeof candidate?.name === 'string' ? candidate.name : 'Error',
    }));
  }
  sendApiError(res, status, message);
};
