import { z } from 'zod';
import { ApiError } from '../../utils/ApiError.js';

export const reviewFlags = ['owner_review', 'content_conflict', 'unverified_endorsement', 'counter_claim', 'generic_social_url', 'placeholder_url', 'missing_asset'];
export const text = (max) => z.string().min(1).max(max).refine((value) => value.trim().length > 0);
export const optionalText = (max) => z.string().max(max).optional();
export const order = z.number().int().min(0).max(100_000);
export const slug = z.string().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const objectId = z.string().regex(/^[a-f\d]{24}$/i);

export const assetPath = z.string().max(512).refine((value) => /^\/(images|models)\/[a-zA-Z0-9_./ -]+$/.test(value)
  && !value.split('/').some((part) => part === '..' || part === '.') && !value.includes('//'));
export const httpUrl = z.string().max(2048).refine((value) => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.hostname.includes('*');
  } catch { return false; }
});

export const lifecycleShape = {
  status: z.enum(['draft', 'published']).default('draft'),
  reviewStatus: z.enum(['pending', 'approved', 'rejected']).default('pending'),
  hidden: z.boolean().default(false),
  isDeleted: z.boolean().default(false),
  sortOrder: order.default(0),
  reviewFlags: z.array(z.enum(reviewFlags)).max(50).default([]),
  legacyKey: text(200).nullable().optional(),
  sourceIndex: order.optional(),
  migrationHash: z.string().regex(/^[a-f\d]{64}$/).optional(),
};

export function recordSchema(shape, extraInvariant = () => true) {
  return z.object({ ...lifecycleShape, ...shape }).strict().superRefine((record, context) => {
    if (record.status === 'published' && (record.reviewStatus !== 'approved' || record.hidden || record.isDeleted
      || record.reviewFlags.length || !extraInvariant(record))) {
      context.addIssue({ code: 'custom', path: ['status'], message: 'Publication requirements are not satisfied.' });
    }
  });
}

export function parseInput(schema, input, statusCode = 422) {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ApiError(statusCode, 'VALIDATION_ERROR', 'Input validation failed.', result.error.issues.map((issue) => ({
      field: issue.path.join('.'), code: issue.code,
    })));
  }
  return result.data;
}

export function pick(object, fields) {
  return Object.fromEntries(fields.filter((field) => object[field] !== undefined).map((field) => [field, object[field]]));
}

export const emptyQuery = z.object({}).strict();
export const projectsQuery = z.object({
  page: z.string().regex(/^[1-9]\d{0,3}$/).pipe(z.coerce.number().int().max(1000)).default(1),
  limit: z.string().regex(/^[1-9]\d?$/).pipe(z.coerce.number().int().max(50)).default(12),
  category: z.enum(['professional', 'independent']).optional(),
}).strict();
