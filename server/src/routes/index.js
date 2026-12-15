import { Router } from 'express';
import { healthRoutes } from './health.routes.js';
import { contentRoutes } from './content.routes.js';
import { authRoutes } from '../modules/auth/auth.routes.js';
import { requireOwner, unsafeRequest } from '../modules/auth/auth.middleware.js';
import { adminContentRoutes } from './admin-content.routes.js';
import { contactRoutes, inboxRoutes } from '../modules/messages/message.routes.js';
import { blogRoutes } from '../modules/blog/blog.routes.js';
import { analyticsAdminRoutes, analyticsEventRoutes } from '../modules/analytics/analytics.routes.js';
import { resumeRoutes } from '../modules/resume/resume.routes.js';

export function apiRoutes(isDatabaseReady, repository, { config, persistence }) {
  const router = Router();
  const resume = { resume: persistence?.resume, analytics: persistence?.analytics, repository, isDatabaseReady };
  router.use(healthRoutes(isDatabaseReady));
  router.use(contactRoutes({ messages: persistence?.messages, config, isDatabaseReady }));
  router.use(blogRoutes(persistence?.blog, isDatabaseReady));
  router.use(analyticsEventRoutes({ analytics: persistence?.analytics, repository, config, isDatabaseReady }));
  router.use(resumeRoutes(resume));
  if (persistence?.auth) router.use('/admin', persistence.auth.middleware);
  router.use('/admin/auth', authRoutes({ auth: persistence?.auth, config }));
  const admin = Router();
  admin.use(requireOwner(persistence?.auth));
  admin.use((req, res, next) => ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? next() : unsafeRequest(config)(req, res, next));
  admin.use(analyticsAdminRoutes(persistence?.analytics, isDatabaseReady));
  admin.use(resumeRoutes({ ...resume, owner: true }));
  admin.use(inboxRoutes({ messages: persistence?.messages, isDatabaseReady }));
  if (persistence?.blog) admin.use(adminContentRoutes({ ...persistence.blog, isDatabaseReady }));
  admin.use(adminContentRoutes({ repository, isDatabaseReady }));
  router.use('/admin', admin);
  router.use(contentRoutes({ repository, isDatabaseReady }));
  return router;
}
