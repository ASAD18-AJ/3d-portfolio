import { Buffer } from 'node:buffer';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { z } from 'zod';
import { ApiError } from '../../utils/ApiError.js';
import { arrayField, contentSchema, stringField } from '../shared/model.js';
import { assetPath, optionalText, order, recordSchema, slug, text } from '../shared/validation.js';
import { createRepository } from '../shared/repository.js';

const tag = slug.max(40);
const cover = assetPath.refine((path) => /^\/images\/.+\.(?:png|jpe?g|webp|avif|gif)$/i.test(path));
function safeDestination(value) {
  if (value.includes('\\') || [...value].some((character) => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127)) return false;
  if (/^#[a-zA-Z0-9_-]+$/.test(value) || /^\/(?!\/)/.test(value)) return true;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

export function safeMarkdown(value) {
  if (Buffer.byteLength(value, 'utf8') > 12000 || value.includes('\0')) return false;
  const pending = [fromMarkdown(value)];
  while (pending.length) {
    const node = pending.pop();
    if (['html', 'image', 'imageReference'].includes(node.type)) return false;
    if (['link', 'definition'].includes(node.type) && !safeDestination(node.url)) return false;
    if (node.children) pending.push(...node.children);
  }
  return true;
}

const fields = {
  title: text(200), slug, excerpt: text(500), body: text(12000).refine(safeMarkdown),
  coverPath: cover.optional(), tags: z.array(tag).max(12).refine((tags) => new Set(tags).size === tags.length),
  seoTitle: optionalText(160), seoDescription: optionalText(300),
};
const input = z.object({ ...fields, hidden: z.boolean().optional(), sortOrder: order.optional() }).strict();
const record = recordSchema({ ...fields, publishedAt: z.date().optional() }, (post) => !!post.publishedAt);
export const blogSummaryFields = ['title', 'slug', 'excerpt', 'coverPath', 'tags', 'publishedAt'];

export function createBlog(connection, clock = Date.now) {
  const schema = contentSchema({
    title: stringField(200, true), slug: stringField(120, true), excerpt: stringField(500, true),
    body: stringField(12000, true), coverPath: stringField(512), tags: arrayField(String),
    seoTitle: stringField(160), seoDescription: stringField(300), publishedAt: Date,
  }, record, { singleton: true });
  schema.index({ slug: 1 }, { unique: true });
  const orderIndex = { status: 1, reviewStatus: 1, hidden: 1, isDeleted: 1, sortOrder: 1, publishedAt: -1, _id: -1 };
  schema.index(orderIndex);
  schema.index({ tags: 1, ...orderIndex });
  const BlogPost = connection.models.PortfolioBlogPost ?? connection.model('PortfolioBlogPost', schema, 'blog_posts');
  return {
    repository: createRepository({ 'blog-posts': BlogPost }),
    definitions: { 'blog-posts': {
      input, record, publicationFields: (post) => ({ publishedAt: post.publishedAt ?? new Date(clock()) }),
      checkTransition: (action, post) => {
        const required = action === 'unpublish' ? 'published' : 'draft';
        if (post.status !== required) throw new ApiError(409, 'INVALID_TRANSITION', 'This action is unavailable in the current article state.');
      },
      fieldsForAdminList: [...blogSummaryFields, 'status', 'reviewStatus', 'isDeleted', 'hidden', 'sortOrder', '__v', 'createdAt', 'updatedAt'],
    } },
  };
}
