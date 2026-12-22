import { Router } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { emptyQuery, parseInput, pick, projectsQuery, slug } from '../shared/validation.js';
import { publicFilter } from '../shared/public.service.js';
import { blogSummaryFields } from './blog.js';

const querySchema = projectsQuery.omit({ category: true }).extend({ tag: slug.max(40).optional() });
const dto = (record, fields) => ({ id: String(record._id), ...pick(record, fields) });

export function blogRoutes(blog, isDatabaseReady) {
  const router = Router();
  const kind = 'blog-posts';
  const filter = { ...publicFilter(kind), publishedAt: { $type: 'date' } };
  router.use('/blog-posts', (_req, _res, next) => {
    if (!blog || !isDatabaseReady()) return next(new ApiError(503, 'CONTENT_UNAVAILABLE', 'The blog is unavailable.'));
    next();
  });
  router.get('/blog-posts', async (req, res) => {
    const { page, limit, tag } = parseInput(querySchema, req.query, 400);
    const criteria = { ...filter, ...(tag && { tags: tag }) };
    const [posts, total] = await Promise.all([
      blog.repository.list(kind, { filter: criteria, fields: blogSummaryFields, skip: (page - 1) * limit, limit, sort: { sortOrder: 1, publishedAt: -1, _id: -1 } }),
      blog.repository.count(kind, criteria),
    ]);
    res.json({ success: true, data: posts.map((post) => dto(post, blogSummaryFields)), meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  });
  router.get('/blog-posts/:slug', async (req, res) => {
    parseInput(emptyQuery, req.query, 400);
    const fields = [...blogSummaryFields, 'body', 'seoTitle', 'seoDescription'];
    const post = await blog.repository.findOne(kind, { ...filter, slug: parseInput(slug, req.params.slug, 400) }, { fields });
    if (!post) throw new ApiError(404, 'NOT_FOUND', 'Article not found.');
    res.json({ success: true, data: dto(post, fields) });
  });
  return router;
}
