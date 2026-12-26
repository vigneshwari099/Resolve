import type { NextFunction, Request, Response } from 'express';

const SENSITIVE_KEY_PATTERN =
  /authorization|cookie|token|secret|api[-_]?key|password|credential|private[-_]?key/i;

const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const LONG_DIGITS_PATTERN = /\b(?:\d[ -]*?){10,19}\b/g;
const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi;
const API_KEY_PATTERN = /\b(?:AIza[0-9A-Za-z\-_]{20,}|sk-[A-Za-z0-9]{16,})\b/g;

export function redactSensitiveString(input: string): string {
  return input
    .replace(BEARER_PATTERN, 'Bearer [REDACTED]')
    .replace(API_KEY_PATTERN, '[REDACTED_KEY]')
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]')
    .replace(LONG_DIGITS_PATTERN, '[REDACTED_NUMBER]');
}

export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) return value;
  if (typeof value === 'string') return redactSensitiveString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactSensitiveData(item, depth + 1));
  }
  if (typeof value === 'object') {
    const output: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        output[key] = '[REDACTED]';
      } else {
        output[key] = redactSensitiveData(val, depth + 1);
      }
    }
    return output;
  }
  return '[UNSERIALIZABLE]';
}

export function safeServerLog(level: 'info' | 'warn' | 'error', event: string, meta?: Record<string, unknown>) {
  const payload = {
    level,
    event,
    timestamp: new Date().toISOString(),
    ...(meta ? { meta: redactSensitiveData(meta) } : {}),
  };
  if (level === 'error') {
    console.error(JSON.stringify(payload));
  } else if (level === 'warn') {
    console.warn(JSON.stringify(payload));
  } else {
    console.log(JSON.stringify(payload));
  }
}

export function toLogCategoryCode(category: string | null | undefined): string | null {
  switch (category) {
    case 'Failed Payment':
      return 'payment_issue';
    case 'Delayed Refund':
      return 'delayed_refund';
    case 'Incorrect Billing':
      return 'incorrect_billing';
    case 'Consumer Dispute':
      return 'consumer_dispute';
    default:
      return category ? 'other' : null;
  }
}

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  keyResolver: (req: Request) => string;
}

export function createRateLimiter(options: RateLimitOptions) {
  const buckets = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = options.keyResolver(req);
    const windowStart = now - options.windowMs;

    const timestamps = (buckets.get(key) || []).filter((t) => t > windowStart);
    if (timestamps.length >= options.maxRequests) {
      const oldest = timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests. Please wait briefly before trying again.',
        retryAfterSec,
      });
      return;
    }

    timestamps.push(now);
    buckets.set(key, timestamps);

    // Opportunistic cleanup to keep memory bounded
    if (buckets.size > 5000) {
      for (const [bucketKey, vals] of buckets.entries()) {
        if (vals.every((t) => t <= windowStart)) {
          buckets.delete(bucketKey);
        }
      }
    }

    next();
  };
}

export function requestTimeout(timeoutMs: number) {
  return (_req: Request, res: Response, next: NextFunction) => {
    const timer = setTimeout(() => {
      if (!res.headersSent) {
        res.status(504).json({
          error: 'REQUEST_TIMEOUT',
          message: 'The request took too long to complete. Please try again.',
        });
      }
    }, timeoutMs);

    res.on('finish', () => clearTimeout(timer));
    res.on('close', () => clearTimeout(timer));
    next();
  };
}

export function safeErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (res.headersSent) return;

  const maybeErr = err as { code?: string; status?: number; type?: string; message?: string };

  if (maybeErr?.code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({
      error: 'FILE_TOO_LARGE',
      message: 'Evidence file exceeds the 5 MB maximum size limit.',
    });
    return;
  }

  if (maybeErr?.type === 'entity.too.large') {
    res.status(413).json({
      error: 'PAYLOAD_TOO_LARGE',
      message: 'Request body exceeds the allowed size limit.',
    });
    return;
  }

  if (maybeErr?.status === 400) {
    res.status(400).json({
      error: 'INVALID_REQUEST',
      message: 'Malformed request payload.',
    });
    return;
  }

  safeServerLog('error', 'unhandled_api_error', {
    code: maybeErr?.code || 'INTERNAL_ERROR',
    message: maybeErr?.message || 'Unknown error',
  });

  res.status(500).json({
    error: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected error occurred while processing your request.',
  });
}
