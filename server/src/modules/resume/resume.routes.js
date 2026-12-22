import { Router } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { emptyQuery, parseInput } from '../shared/validation.js';
import { privacyOptOut } from '../analytics/analytics.js';

export function resumeRoutes({ resume, repository, analytics, isDatabaseReady, owner = false }) {
  const router = Router();
  router.use('/resume', (_req, _res, next) => {
    if (!resume || !repository || !isDatabaseReady()) return next(new ApiError(503, 'RESUME_UNAVAILABLE', 'The résumé service is unavailable.'));
    next();
  });
  router.get('/resume', async (req, res) => {
    parseInput(emptyQuery, req.query, 400);
    res.json({ success: true, data: await resume.get(repository, owner) });
  });
  if (owner) {
    router.patch('/resume', async (req, res) => {
      parseInput(emptyQuery, req.query, 400);
      res.json({ success: true, data: await resume.save(req.body) });
    });
  } else {
    router.get('/resume/download', async (req, res) => {
      parseInput(emptyQuery, req.query, 400);
      const head = req.method === 'HEAD';
      const file = await resume.download(repository, !head);
      if (!head && analytics && !privacyOptOut(req)) res.once('finish', () => {
        if (res.statusCode === 200) void analytics.record('resume_request', 'resume').catch(() => {});
      });
      res.attachment(file.filename).type('application/pdf').set('Content-Length', String(file.size));
      res.end(head ? undefined : file.bytes);
    });
  }
  return router;
}
