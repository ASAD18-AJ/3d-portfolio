import { readFile } from 'node:fs/promises';
import process from 'node:process';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';

export const ATLAS_SEED_VARIABLE = 'ATLAS_SEED_URI';
export const ATLAS_DEVELOPMENT_DATABASE = 'portfolio_cms_dev';

export function validateLocalSeedUri(uri) {
  let url;
  try { url = new URL(uri); } catch { /* Never include supplied connection values in errors. */ }
  if (!url || url.protocol !== 'mongodb:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    || url.username || url.password || url.search || url.hash
    || !/^\/portfolio_cms_(dev|test|smoke)(?:_[a-zA-Z0-9_]+)?$/.test(url.pathname)) {
    throw new ApiError(422, 'LOCAL_DATABASE_REQUIRED', 'Use a credential-free loopback MongoDB URI and an explicitly disposable portfolio_cms_dev, portfolio_cms_test, or portfolio_cms_smoke database (optional suffix allowed).');
  }
  return uri;
}

export async function readAtlasSeedUri({ environment = process.env, readEnvironmentFile = readFile } = {}) {
  let value;
  if (Object.hasOwn(environment, ATLAS_SEED_VARIABLE)) {
    value = environment[ATLAS_SEED_VARIABLE];
  } else {
    try {
      // Parse privately without populating process.env or using MONGODB_URI.
      const contents = await readEnvironmentFile(new URL('../../.env', import.meta.url));
      value = dotenv.parse(contents)[ATLAS_SEED_VARIABLE];
    } catch (error) {
      if (error?.code !== 'ENOENT') throw new ApiError(422, 'SEED_ENV_UNREADABLE', 'Unable to read the private backend environment file.');
    }
  }
  if (typeof value !== 'string' || !value.trim()) {
    throw new ApiError(422, 'SEED_ENV_REQUIRED', 'Set ATLAS_SEED_URI privately to an explicit portfolio_cms_dev connection. MONGODB_URI is never a seed fallback.');
  }
  return value.trim();
}

const allowedOptions = new Set(['retrywrites', 'w', 'appname', 'authsource', 'authmechanism', 'tls', 'ssl', 'readpreference']);

export function validateAtlasSeedUri(uri) {
  try {
    if (typeof uri !== 'string' || /[\r\n\s]/.test(uri)) throw new Error();
    const url = new URL(uri);
    if (url.protocol !== 'mongodb+srv:' || url.port || url.hash
      || !/^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+mongodb\.net$/i.test(url.hostname)
      || url.pathname !== `/${ATLAS_DEVELOPMENT_DATABASE}`) throw new Error();
    const seen = new Set();
    for (const [name, value] of url.searchParams) {
      const key = name.toLowerCase();
      if (!allowedOptions.has(key) || seen.has(key) || value.includes(';')) throw new Error();
      seen.add(key);
      if (['tls', 'ssl'].includes(key) && value !== 'true') throw new Error();
      if (key === 'readpreference' && value !== 'primary') throw new Error();
      if (key === 'w' && value !== 'majority') throw new Error();
    }
    // Constructor parsing does not resolve SRV/DNS or open a connection.
    const client = new mongoose.mongo.MongoClient(uri);
    if (client.options.dbName !== ATLAS_DEVELOPMENT_DATABASE || client.options.tls !== true
      || client.options.readPreference.mode !== 'primary') throw new Error();
    const firstLabel = url.hostname.split('.')[0];
    return Object.freeze({
      mode: 'atlas-dev', seedVariable: ATLAS_SEED_VARIABLE,
      maskedHostname: `${firstLabel.slice(0, 2)}***.***.mongodb.net`,
      database: ATLAS_DEVELOPMENT_DATABASE,
    });
  } catch {
    throw new ApiError(422, 'INVALID_ATLAS_SEED_TARGET', 'Atlas seeding requires a mongodb+srv Atlas host, exactly portfolio_cms_dev, verified TLS and primary reads. Only documented connection options are allowed. No production override exists.');
  }
}

export function localSeedTarget(uri) {
  validateLocalSeedUri(uri);
  const url = new URL(uri);
  return Object.freeze({ mode: 'local', maskedHostname: url.hostname, database: url.pathname.slice(1) });
}
