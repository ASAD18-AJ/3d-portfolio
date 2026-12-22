import { Router } from 'express';
import { z } from 'zod';
import { routeRateLimit } from '../../middleware/security.js';
import { ApiError } from '../../utils/ApiError.js';
import { publicFilter } from '../shared/public.service.js';
import { emptyQuery, httpUrl, parseInput, slug } from '../shared/validation.js';
import { privacyOptOut } from './analytics.js';

const eventInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('home_view') }).strict(),
  z.object({ type: z.literal('project_link_click'), slug }).strict(),
]);

export function analyticsEventRoutes({ analytics, repository, config, isDatabaseReady }) {
  const router = Router();
  router.post('/analytics/events', routeRateLimit(30, 'ANALYTICS_RATE_LIMITED'), async (req, res) => {
    if (!config.CORS_ORIGIN.includes(req.get('Origin'))) throw new ApiError(403, 'ORIGIN_REQUIRED', 'An approved Origin is required.');
    parseInput(emptyQuery, req.query, 400);
    const event = parseInput(eventInput, req.body, 400);
    if (privacyOptOut(req)) return res.status(204).end();
    if (!analytics || !repository || !isDatabaseReady()) throw new ApiError(503, 'ANALYTICS_UNAVAILABLE', 'Analytics are unavailable.');
    let subject;
    if (event.type === 'project_link_click') {
      const project = await repository.findOne('projects', { ...publicFilter('projects'), slug: event.slug }, { fields: ['projectLink'] });
      if (!project || !httpUrl.safeParse(project.projectLink).success) throw new ApiError(404, 'NOT_FOUND', 'Published project link not found.');
      subject = String(project._id);
    }
    await analytics.record(event.type, subject);
    res.status(204).end();
  });
  return router;
}

export function analyticsAdminRoutes(analytics, isDatabaseReady) {
  const router = Router();
  router.get('/analytics', async (req, res) => {
    if (!analytics || !isDatabaseReady()) throw new ApiError(503, 'ANALYTICS_UNAVAILABLE', 'Analytics are unavailable.');
    res.json({ success: true, data: await analytics.report(req.query) });
  });
  return router;
}
