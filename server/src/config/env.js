import { fileURLToPath } from 'node:url';
import process from 'node:process';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { z } from 'zod';
import { isIP } from 'node:net';

const rules = {
  NODE_ENV: 'must be development, test, or production',
  PORT: 'must be an integer between 1 and 65535',
  BIND_HOST: 'must be 127.0.0.1, ::1, or 0.0.0.0',
  MONGODB_URI: 'must be a valid mongodb:// or mongodb+srv:// connection string',
  MONGODB_EXPECTED_DATABASE: 'must be a database name with 1 to 63 ASCII letters, numbers, underscores, or hyphens',
  CORS_ORIGIN: 'must list exact HTTP(S) origins separated by commas (no wildcard, credentials, path, or trailing slash)',
  LOG_LEVEL: 'must be fatal, error, warn, info, debug, trace, or silent',
  SESSION_SECRET: 'must be a random base64url secret of at least 43 characters',
  SESSION_SECRET_PREVIOUS: 'must contain at most two valid previous session secrets',
  SESSION_IDLE_MINUTES: 'must be an integer from 1 to 120',
  SESSION_ABSOLUTE_HOURS: 'must be an integer from 1 to 24',
  BCRYPT_COST: 'must be an integer from 4 to 14 (at least 12 outside tests)',
  TRUSTED_PROXIES: 'must list explicit IP addresses or CIDRs; trust-all ranges and aliases are forbidden',
  LOGIN_RATE_LIMIT_MAX: 'must be an integer from 1 to 100',
  CONTACT_RATE_LIMIT_MAX: 'must be an integer from 1 to 100',
  CONTACT_RETENTION_DAYS: 'must be an integer from 1 to 730',
  MAIL_ENABLED: 'must be true or false', SMTP_HOST: 'must be a hostname', SMTP_PORT: 'must be a valid port',
  SMTP_SECURE: 'must be true or false', SMTP_USER: 'must be a nonempty string', SMTP_PASSWORD: 'must be a nonempty string',
  MAIL_FROM: 'must be a single email address', CONTACT_NOTIFICATION_TO: 'must be a single email address',
};

const integer = (min, max, fallback) => z.string().regex(/^\d+$/).pipe(z.coerce.number().int().min(min).max(max)).default(fallback);
const secret = z.string().min(43).max(256).regex(/^[A-Za-z0-9_-]+$/).refine((value) => new Set(value).size >= 16);
const optional = (schema) => z.preprocess((value) => value === '' ? undefined : value, schema.optional());
const boolean = (fallback) => z.enum(['true', 'false']).transform((value) => value === 'true').default(fallback);
function trustedProxy(value) {
  const [address, prefix, extra] = value.split('/');
  const family = isIP(address);
  return Boolean(family) && extra === undefined && (prefix === undefined || (/^\d+$/.test(prefix) && Number(prefix) > 0 && Number(prefix) <= (family === 4 ? 32 : 128)));
}

function isOrigin(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol)
      && url.origin === value
      && !url.hostname.includes('*')
      && !url.username
      && !url.password;
  } catch {
    return false;
  }
}

function isMongoUri(value) {
  if (!/^mongodb(?:\+srv)?:\/\/\S+$/.test(value)) return false;
  try {
    // Construction parses the URI without opening a connection or resolving DNS.
    new mongoose.mongo.MongoClient(value);
    return true;
  } catch {
    return false;
  }
}

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.string().regex(/^\d+$/).pipe(z.coerce.number().int().min(1).max(65535)).default(3000),
  BIND_HOST: optional(z.enum(['127.0.0.1', '::1', '0.0.0.0'])),
  MONGODB_URI: z.string().trim().refine(isMongoUri),
  MONGODB_EXPECTED_DATABASE: optional(z.string().regex(/^[A-Za-z0-9_-]{1,63}$/)),
  CORS_ORIGIN: z.string().transform((value) => value.split(',').map((origin) => origin.trim()))
    .pipe(z.array(z.string().refine(isOrigin)).min(1)),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  SESSION_SECRET: optional(secret),
  SESSION_SECRET_PREVIOUS: optional(z.string().transform((value) => value.split(',').map((item) => item.trim())).pipe(z.array(secret).max(2))),
  SESSION_IDLE_MINUTES: integer(1, 120, 30), SESSION_ABSOLUTE_HOURS: integer(1, 24, 8),
  BCRYPT_COST: integer(4, 14, 12),
  TRUSTED_PROXIES: z.string().transform((value) => value ? value.split(',').map((item) => item.trim()) : []).pipe(z.array(z.string().refine(trustedProxy)).max(20)).default([]),
  LOGIN_RATE_LIMIT_MAX: integer(1, 100, 5), CONTACT_RATE_LIMIT_MAX: integer(1, 100, 5),
  CONTACT_RETENTION_DAYS: integer(1, 730, 180),
  MAIL_ENABLED: boolean(false), SMTP_HOST: optional(z.string().max(253).regex(/^[a-zA-Z0-9.-]+$/)),
  SMTP_PORT: integer(1, 65535, 587), SMTP_SECURE: boolean(false),
  SMTP_USER: optional(z.string().min(1).max(500)), SMTP_PASSWORD: optional(z.string().min(1).max(1000)),
  MAIL_FROM: optional(z.email().max(254)), CONTACT_NOTIFICATION_TO: optional(z.email().max(254)),
}).strict();

export class ConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

export function parseEnv(source) {
  // Validate only application keys; unrelated OS environment variables are expected.
  const input = Object.fromEntries(Object.keys(rules).map((key) => [key, source[key]]));
  const result = schema.safeParse(input);
  if (!result.success) {
    const keys = [...new Set(result.error.issues.map((issue) => issue.path[0]))];
    // Never include Zod input values or raw errors, which can contain credentials.
    throw new ConfigurationError(`Invalid environment configuration: ${keys.map((key) => `${key} ${rules[key]}`).join('; ')}.`);
  }
  return Object.freeze({ ...result.data, CORS_ORIGIN: Object.freeze([...new Set(result.data.CORS_ORIGIN)]) });
}

export function loadEnv() {
  const result = dotenv.config({
    path: fileURLToPath(new URL('../../.env', import.meta.url)),
    override: false,
    quiet: true,
  });
  if (result.error && result.error.code !== 'ENOENT') {
    throw new ConfigurationError('Unable to read server/.env. Check file permissions.');
  }
  return validateRuntimeConfig(parseEnv(process.env));
}

export function validateRuntimeConfig(config) {
  if (!config.SESSION_SECRET) throw new ConfigurationError('SESSION_SECRET is required for the web runtime; generate a random secret privately.');
  if (config.NODE_ENV !== 'test' && config.BCRYPT_COST < 12) throw new ConfigurationError('BCRYPT_COST must be at least 12 outside tests.');
  if (config.NODE_ENV === 'production' && config.CORS_ORIGIN.some((origin) => !origin.startsWith('https://'))) {
    throw new ConfigurationError('Production CORS_ORIGIN values must use HTTPS.');
  }
  if (config.MAIL_ENABLED && ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM', 'CONTACT_NOTIFICATION_TO'].some((key) => !config[key])) {
    throw new ConfigurationError('Enabled email requires SMTP_HOST, SMTP_USER, SMTP_PASSWORD, MAIL_FROM and CONTACT_NOTIFICATION_TO.');
  }
  return config;
}

export function validateDatabaseTarget(config) {
  if (!config.MONGODB_EXPECTED_DATABASE) {
    if (config.NODE_ENV === 'production') {
      throw new ConfigurationError('Production startup requires MONGODB_EXPECTED_DATABASE.');
    }
    return;
  }

  // A driver can fall back to a database when no path was specified.
  const hasDatabasePath = /^mongodb(?:\+srv)?:\/\/[^/?]+\/[^/?]+(?:\?|$)/.test(config.MONGODB_URI);
  let options;
  try {
    options = new mongoose.mongo.MongoClient(config.MONGODB_URI).options;
  } catch {
    throw new ConfigurationError('MONGODB_URI is invalid.');
  }
  if (!hasDatabasePath || options.dbName !== config.MONGODB_EXPECTED_DATABASE) {
    throw new ConfigurationError('MONGODB_URI must explicitly select MONGODB_EXPECTED_DATABASE.');
  }
  // The driver translates some URI flags into Node TLS options during parsing.
  if (config.NODE_ENV === 'production' && (!options.tls || options.rejectUnauthorized === false
      || options.checkServerIdentity || options.tlsInsecure)) {
    throw new ConfigurationError('Production MongoDB connections require TLS with certificate and hostname verification.');
  }
}
