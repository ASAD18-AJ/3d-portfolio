import { Router } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { parseInput, emptyQuery } from '../shared/validation.js';
import { loginInput } from './password.js';
import { cookieName, cookieOptions } from './auth.runtime.js';
import { destroySession, newCsrfToken, regenerateSession, requireOwner, saveSession, unsafeRequest } from './auth.middleware.js';
import { routeRateLimit } from '../../middleware/security.js';

const profile = (owner) => ({ id: 'owner', email: owner.email, role: owner.role });
export function authRoutes({ auth, config }) {
  const router = Router();
  const csrf = unsafeRequest(config);
  router.get('/csrf', routeRateLimit(30, 'CSRF_RATE_LIMITED'), async (req, res) => {
    parseInput(emptyQuery, req.query, 400);
    if (!auth || !req.session) throw new ApiError(503, 'AUTH_UNAVAILABLE', 'Authentication persistence is unavailable.');
    if (!req.session.csrfToken || req.session.absoluteExpiresAt <= auth.clock()) {
      await regenerateSession(req);
      req.session.csrfToken = newCsrfToken();
      req.session.absoluteExpiresAt = auth.clock() + config.SESSION_ABSOLUTE_HOURS * 3_600_000;
      await saveSession(req);
    }
    res.json({ success: true, data: { csrfToken: req.session.csrfToken } });
  });
  router.post('/login', routeRateLimit(config.LOGIN_RATE_LIMIT_MAX, 'LOGIN_RATE_LIMITED'), csrf, async (req, res) => {
    const input = parseInput(loginInput, req.body, 400);
    if (!auth) throw new ApiError(503, 'AUTH_UNAVAILABLE', 'Authentication persistence is unavailable.');
    const owner = await auth.Owner.findById('owner').select('+passwordHash').lean();
    const matches = await auth.passwords.check(input.password, owner?.passwordHash);
    if (!matches || !owner || !owner.active || owner.role !== 'owner' || input.email !== owner.email) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }
    await regenerateSession(req);
    req.session.ownerId = 'owner';
    req.session.authVersion = owner.authVersion;
    req.session.absoluteExpiresAt = auth.clock() + config.SESSION_ABSOLUTE_HOURS * 3_600_000;
    req.session.csrfToken = newCsrfToken();
    await saveSession(req);
    res.json({ success: true, data: { owner: profile(owner) } });
  });
  router.get('/me', requireOwner(auth), (req, res) => res.json({ success: true, data: profile(req.owner) }));
  router.post('/logout', requireOwner(auth), csrf, async (req, res) => {
    await destroySession(req);
    res.clearCookie(cookieName(config), cookieOptions(config));
    res.json({ success: true, data: { loggedOut: true } });
  });
  router.use((_req, _res, next) => next(new ApiError(404, 'NOT_FOUND', 'Route not found.')));
  return router;
}
