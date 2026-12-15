import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../utils/ApiError.js';
import { contentDefinitions } from '../modules/content.js';
import { createAdminContentService } from '../modules/shared/admin.service.js';
import { objectId, parseInput, pick, reviewFlags } from '../modules/shared/validation.js';

const version = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const versionBody = z.object({ version }).strict();
const editBody = versionBody.extend({ data: z.record(z.string(), z.unknown()) });
const listQuery = z.object({
  page: z.string().regex(/^[1-9]\d{0,3}$/).pipe(z.coerce.number().max(1000)).default(1),
  limit: z.string().regex(/^[1-9]\d?$/).pipe(z.coerce.number().max(50)).default(20),
  status: z.enum(['draft', 'published']).optional(), reviewStatus: z.enum(['pending', 'approved', 'rejected']).optional(),
  hidden: z.enum(['true', 'false']).optional(), includeArchived: z.enum(['true', 'false']).default('false'),
  sort: z.enum(['sortOrder', 'createdAt']).default('sortOrder'), direction: z.enum(['asc', 'desc']).default('asc'),
}).strict();

function dto(kind, record, definitions) {
  return { id: String(record._id), version: record.__v, createdAt: record.createdAt, updatedAt: record.updatedAt,
    ...pick(record, Object.keys(definitions[kind].record.shape)) };
}
function editableInput(kind, data, definitions) {
  const result = { ...data };
  for (const [key, value] of Object.entries(result)) {
    const schema = definitions[kind].input.shape[key];
    if (value === null && schema?.isOptional() && !schema.safeParse(null).success) result[key] = undefined;
  }
  if (kind === 'experiences') {
    for (const key of ['startDate', 'endDate']) {
      if (typeof result[key] === 'string') result[key] = new Date(parseInput(z.union([z.iso.date(), z.iso.datetime()]), result[key], 400));
    }
  }
  return result;
}

export function adminContentRoutes({ repository, isDatabaseReady, definitions = contentDefinitions }) {
  const router = Router();
  const prefix = Object.keys(definitions).map((kind) => `/${kind === 'site_settings' ? 'site-settings' : kind}`);
  router.use(prefix, (_req, _res, next) => {
    if (!repository || !isDatabaseReady()) return next(new ApiError(503, 'CONTENT_UNAVAILABLE', 'Content database is not ready.'));
    next();
  });
  const serialize = (kind, record) => dto(kind, record, definitions);
  for (const kind of Object.keys(definitions).filter((key) => key !== 'site_settings')) {
    const service = createAdminContentService(kind, repository, definitions[kind]);
    const base = `/${kind}`;
    router.get(base, async (req, res) => {
      const schema = kind === 'projects' ? listQuery.extend({ category: z.enum(['professional', 'independent']).optional() }) : listQuery;
      const query = parseInput(schema, req.query, 400);
      const filter = { ...(query.includeArchived === 'true' ? {} : { isDeleted: false }),
        ...pick(query, ['status', 'reviewStatus', 'category']), ...(query.hidden ? { hidden: query.hidden === 'true' } : {}) };
      const direction = query.direction === 'desc' ? -1 : 1;
      const [records, total] = await Promise.all([
        repository.list(kind, { filter, fields: definitions[kind].fieldsForAdminList, skip: (query.page - 1) * query.limit, limit: query.limit, sort: { [query.sort]: direction, _id: direction } }),
        repository.count(kind, filter),
      ]);
      res.json({ success: true, data: records.map((record) => serialize(kind, record)), meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } });
    });
    router.post(base, async (req, res) => res.status(201).json({ success: true, data: serialize(kind, await service.create(editableInput(kind, req.body, definitions))) }));
    router.get(`${base}/:id`, async (req, res) => {
      const record = await repository.getById(kind, parseInput(objectId, req.params.id, 400));
      if (!record || record.isDeleted) throw new ApiError(404, 'NOT_FOUND', 'Content not found.');
      res.json({ success: true, data: serialize(kind, record) });
    });
    router.patch(`${base}/:id`, async (req, res) => {
      const body = parseInput(editBody, req.body, 400);
      res.json({ success: true, data: serialize(kind, await service.update(req.params.id, editableInput(kind, body.data, definitions), { version: body.version })) });
    });
    router.delete(`${base}/:id`, async (req, res) => res.json({ success: true, data: serialize(kind, await service.archive(req.params.id, parseInput(versionBody, req.body, 400))) }));
    for (const action of ['approve', 'publish', 'unpublish', ...(kind === 'testimonials' ? ['verify'] : [])]) {
      router.post(`${base}/:id/${action}`, async (req, res) => {
        const schema = action === 'approve' ? versionBody.extend({ resolvedFlags: z.array(z.enum(reviewFlags)).max(50).default([]) }) : versionBody;
        res.json({ success: true, data: serialize(kind, await service[action](req.params.id, parseInput(schema, req.body, 400))) });
      });
    }
    router.post(`${base}/:id/reorder`, async (req, res) => {
      const body = parseInput(versionBody.extend({ sortOrder: z.number().int().min(0).max(100_000) }), req.body, 400);
      res.json({ success: true, data: serialize(kind, await service.reorder(req.params.id, body.sortOrder, { version: body.version })) });
    });
  }
  if (!definitions.site_settings) return router;
  const settings = createAdminContentService('site_settings', repository);
  async function singleton() {
    const record = await repository.findOne('site_settings', { singletonKey: 'portfolio', isDeleted: false });
    if (!record) throw new ApiError(404, 'NOT_FOUND', 'Site settings not found.');
    return record;
  }
  router.get('/site-settings', async (_req, res) => res.json({ success: true, data: serialize('site_settings', await singleton()) }));
  router.patch('/site-settings', async (req, res) => {
    const body = parseInput(editBody.extend({ version: version.nullable() }), req.body, 400);
    const existing = await repository.findOne('site_settings', { singletonKey: 'portfolio' });
    let result;
    if (!existing && body.version === null) result = await settings.create(body.data);
    else if (existing && body.version !== null) result = await settings.update(String(existing._id), body.data, { version: body.version });
    else throw new ApiError(409, 'VERSION_CONFLICT', 'Reload the settings singleton before editing.');
    res.json({ success: true, data: serialize('site_settings', result) });
  });
  for (const action of ['approve', 'publish', 'unpublish']) {
    router.post(`/site-settings/${action}`, async (req, res) => {
      const schema = action === 'approve' ? versionBody.extend({ resolvedFlags: z.array(z.enum(reviewFlags)).max(50).default([]) }) : versionBody;
      const body = parseInput(schema, req.body, 400);
      res.json({ success: true, data: serialize('site_settings', await settings[action](String((await singleton())._id), body)) });
    });
  }
  return router;
}
