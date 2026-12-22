import { Router } from 'express';
import { ApiError } from '../utils/ApiError.js';
import { createPublicContentService } from '../modules/shared/public.service.js';
import { emptyQuery, parseInput, projectsQuery, slug } from '../modules/shared/validation.js';

export function contentRoutes({ repository, isDatabaseReady }) {
  const router = Router();
  const service = createPublicContentService(repository);
  const read = (querySchema, handler) => async (req, res) => {
    const query = parseInput(querySchema, req.query, 400);
    if (!repository || !isDatabaseReady()) throw new ApiError(503, 'CONTENT_UNAVAILABLE', 'Content database is not ready.');
    res.json({ success: true, ...await handler(req, query) });
  };
  router.get('/projects', read(projectsQuery, (_req, query) => service.projects(query)));
  router.get('/projects/:slug', read(emptyQuery, (req) => service.project(parseInput(slug, req.params.slug, 400))));
  for (const kind of ['experiences', 'skills', 'testimonials']) {
    router.get(`/${kind}`, read(emptyQuery, () => service.list(kind)));
  }
  router.get('/site-settings', read(emptyQuery, () => service.settings()));
  return router;
}
