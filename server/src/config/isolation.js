import { ApiError } from '../utils/ApiError.js';

export function disposableTarget(uri) {
  try {
    const url = new URL(uri);
    if (url.protocol !== 'mongodb:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
      || url.username || url.password || url.search || url.hash
      || !/^\/portfolio_cms_(test|smoke)_[A-Za-z0-9_]+$/.test(url.pathname)) throw new Error();
    return { maskedHostname: url.hostname, database: url.pathname.slice(1) };
  } catch {
    throw new ApiError(422, 'DISPOSABLE_DATABASE_REQUIRED', 'An explicit credential-free loopback URI with a unique portfolio_cms_test_ or portfolio_cms_smoke_ database is required. Atlas and application databases are forbidden.');
  }
}
