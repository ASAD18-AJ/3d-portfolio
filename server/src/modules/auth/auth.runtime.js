import { randomBytes } from 'node:crypto';
import session from 'express-session';
import { authModels } from './auth.model.js';
import { MongoSessionStore } from './session.store.js';
import { passwordTools } from './password.js';

export const cookieName = (config) => config.NODE_ENV === 'production' ? '__Secure-portfolio.sid' : 'portfolio.sid';
export const cookieOptions = (config) => ({ httpOnly: true, secure: config.NODE_ENV === 'production', sameSite: 'lax', path: '/api/v1/admin' });

export function createAuthRuntime({ connection, config, clock = Date.now }) {
  const models = authModels(connection);
  const store = new MongoSessionStore({ Session: models.Session, idleMs: config.SESSION_IDLE_MINUTES * 60_000, clock });
  const middleware = session({
    name: cookieName(config), secret: [config.SESSION_SECRET, ...(config.SESSION_SECRET_PREVIOUS ?? [])],
    store, resave: false, saveUninitialized: false, rolling: true,
    genid: () => randomBytes(32).toString('base64url'),
    cookie: { ...cookieOptions(config), maxAge: config.SESSION_IDLE_MINUTES * 60_000 },
  });
  return { ...models, store, middleware, passwords: passwordTools(config.BCRYPT_COST), clock };
}
