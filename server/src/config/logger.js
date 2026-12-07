import pino from 'pino';

export function createLogger(config, destination) {
  return pino({
    level: config.LOG_LEVEL,
    base: { service: 'portfolio-cms' },
    redact: {
      paths: ['password', 'passwordHash', 'token', 'csrfToken', 'sessionID', 'secret', 'SESSION_SECRET', 'SESSION_SECRET_PREVIOUS', 'SMTP_PASSWORD', 'SMTP_USER', 'MONGODB_URI', 'ATLAS_SEED_URI', 'authorization', 'cookie', 'req.headers.authorization', 'req.headers.cookie', 'req.headers["x-csrf-token"]', 'res.headers["set-cookie"]'],
      censor: '[REDACTED]',
    },
  }, destination);
}
