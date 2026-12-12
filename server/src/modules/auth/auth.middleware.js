import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { ApiError } from '../../utils/ApiError.js';

export const newCsrfToken = () => randomBytes(32).toString('base64url');
export const saveSession = (req) => new Promise((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));
export const regenerateSession = (req) => new Promise((resolve, reject) => req.session.regenerate((error) => error ? reject(error) : resolve()));
export const destroySession = (req) => new Promise((resolve, reject) => req.session.destroy((error) => error ? reject(error) : resolve()));

export function unsafeRequest(config) {
  return (req, _res, next) => {
    if (!config.CORS_ORIGIN.includes(req.get('Origin'))) return next(new ApiError(403, 'ORIGIN_REQUIRED', 'An approved Origin is required.'));
    const received = req.get('X-CSRF-Token');
    const expected = req.session?.csrfToken;
    if (typeof received !== 'string' || typeof expected !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(received)
      || received.length !== expected.length || !timingSafeEqual(Buffer.from(received), Buffer.from(expected))) {
      return next(new ApiError(403, 'CSRF_INVALID', 'A valid session-bound CSRF token is required.'));
    }
    next();
  };
}

export function requireOwner(auth) {
  return async (req, _res, next) => {
    if (!req.session?.ownerId || !auth) throw new ApiError(401, 'AUTH_REQUIRED', 'Owner authentication is required.');
    if (!Number.isSafeInteger(req.session.absoluteExpiresAt) || req.session.absoluteExpiresAt <= auth.clock()) throw new ApiError(401, 'SESSION_EXPIRED', 'Owner authentication is required.');
    const owner = await auth.Owner.findById('owner').lean();
    if (!owner || !owner.active || owner.role !== 'owner' || req.session.ownerId !== 'owner' || owner.authVersion !== req.session.authVersion) {
      await destroySession(req);
      throw new ApiError(401, 'AUTH_REQUIRED', 'Owner authentication is required.');
    }
    req.owner = owner;
    next();
  };
}
