import { Router } from 'express';
import { ApiError } from '../utils/ApiError.js';

export function healthRoutes(isDatabaseReady) {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ success: true, data: { status: 'ok' } });
  });

  router.get('/ready', (_req, res, next) => {
    if (!isDatabaseReady()) {
      res.setHeader('Retry-After', '5');
      return next(new ApiError(503, 'NOT_READY', 'Database is not ready.'));
    }
    return res.json({ success: true, data: { status: 'ready', database: 'connected' } });
  });

  return router;
}
