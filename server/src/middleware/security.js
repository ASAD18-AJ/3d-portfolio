import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { ApiError } from '../utils/ApiError.js';

export const API_RATE_LIMIT = 100;
export const API_RATE_WINDOW_MS = 60_000;

export function allowedCors(origins) {
  return cors({
    origin(origin, callback) {
      if (!origin) return callback(null, false);
      if (origins.includes(origin)) return callback(null, true);
      return callback(new ApiError(403, 'ORIGIN_NOT_ALLOWED', 'Request origin is not allowed.'));
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  });
}

export function routeRateLimit(limit, code) {
  return rateLimit({ windowMs: 15 * 60_000, limit, standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_req, _res, next) => next(new ApiError(429, code, 'Too many requests. Try again later.')) });
}

export function apiRateLimiter() {
  return rateLimit({
    windowMs: API_RATE_WINDOW_MS,
    limit: API_RATE_LIMIT,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    // Infrastructure probes must not cause restarts because an API client is limited.
    skip: (req) => ['GET', 'HEAD'].includes(req.method) && ['/health', '/ready'].includes(req.path),
    handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many requests. Try again later.')),
  });
}
