import express from 'express';
import helmet from 'helmet';
import { requestId } from './middleware/requestId.js';
import { requestLogger } from './middleware/requestLogger.js';
import { allowedCors, apiRateLimiter } from './middleware/security.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';
import { apiRoutes } from './routes/index.js';
import { validateRuntimeConfig } from './config/env.js';
import proxyaddr from 'proxy-addr';

export function createApp({ config, logger, isDatabaseReady = () => false, contentRepository, persistence }) {
  validateRuntimeConfig(config);
  const app = express();
  app.set('env', config.NODE_ENV);
  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUSTED_PROXIES.length ? proxyaddr.compile(config.TRUSTED_PROXIES) : false);
  app.disable('etag');

  app.use(requestId);
  app.use(requestLogger(logger));
  app.use(helmet());
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(allowedCors(config.CORS_ORIGIN));
  app.use('/api/v1', apiRateLimiter());
  app.use(express.json({ limit: '16kb', strict: true, inflate: false }));
  app.use('/api/v1', apiRoutes(isDatabaseReady, contentRepository, { config, persistence }));
  app.use(notFound);
  app.use(errorHandler(logger));

  return app;
}
