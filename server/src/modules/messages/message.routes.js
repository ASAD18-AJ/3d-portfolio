import { Router } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { parseInput, objectId, emptyQuery } from '../shared/validation.js';
import { contactInput, inboxQuery, messagePatch } from './message.validation.js';
import { routeRateLimit } from '../../middleware/security.js';

export function contactRoutes({ messages, config, isDatabaseReady }) {
  const router = Router();
  router.post('/contact', routeRateLimit(config.CONTACT_RATE_LIMIT_MAX, 'CONTACT_RATE_LIMITED'), async (req, res) => {
    const input = parseInput(contactInput, req.body, 400);
    if (!messages || !isDatabaseReady()) throw new ApiError(503, 'CONTACT_UNAVAILABLE', 'Contact storage is unavailable. Please try again later.');
    res.status(202).json(await messages.submit(input));
  });
  return router;
}

export function inboxRoutes({ messages, isDatabaseReady }) {
  const router = Router();
  router.use((_req, _res, next) => {
    if (!messages || !isDatabaseReady()) return next(new ApiError(503, 'CONTACT_UNAVAILABLE', 'Inbox storage is unavailable.'));
    next();
  });
  router.get('/messages', async (req, res) => res.json({ success: true, ...await messages.list(parseInput(inboxQuery, req.query, 400)) }));
  router.get('/messages/:id', async (req, res) => res.json({ success: true, data: await messages.get(parseInput(objectId, req.params.id, 400)) }));
  router.patch('/messages/:id', async (req, res) => res.json({ success: true, data: await messages.update(parseInput(objectId, req.params.id, 400), parseInput(messagePatch, req.body, 400)) }));
  router.post('/messages/:id/retry-notification', async (req, res) => {
    parseInput(emptyQuery, req.body ?? {}, 400);
    res.json({ success: true, data: await messages.retry(parseInput(objectId, req.params.id, 400)) });
  });
  return router;
}
