import { z } from 'zod';
import { ApiError } from '../../utils/ApiError.js';
import { contentDefinitions } from '../content.js';
import { objectId, order, parseInput, pick, reviewFlags } from './validation.js';

const versionInput = z.object({ version: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER) }).strict();
const approvalInput = versionInput.extend({ resolvedFlags: z.array(z.enum(reviewFlags)).max(50).default([]) });

function conflict(error) {
  if (error?.code === 11000) throw new ApiError(409, 'CONFLICT', 'A unique slug, source identity, singleton, or showcase slot is already in use.');
  throw error;
}

// Controllers must require the active owner and session-bound CSRF before writes.
export function createAdminContentService(kind, repository, definition = contentDefinitions[kind]) {
  if (!definition) throw new TypeError('Unknown content kind.');

  async function load(id, options) {
    parseInput(objectId, id);
    const { version } = parseInput(versionInput, options);
    const record = await repository.getById(kind, id);
    if (!record || record.isDeleted) throw new ApiError(404, 'NOT_FOUND', 'Content not found.');
    if (record.__v !== version) throw new ApiError(409, 'VERSION_CONFLICT', 'Content changed. Reload before editing.');
    return record;
  }

  async function save(record, changes) {
    const merged = { ...record, ...changes };
    const validated = parseInput(definition.record, pick(merged, Object.keys(definition.record.shape)));
    try {
      const updated = await repository.replace(kind, String(record._id), record.__v, { ...merged, ...validated });
      if (!updated) throw new ApiError(409, 'VERSION_CONFLICT', 'Content changed. Reload before editing.');
      return updated;
    } catch (error) { return conflict(error); }
  }

  const service = {
    async create(input) {
      const data = parseInput(definition.input, input);
      const record = parseInput(definition.record, {
        ...data, status: 'draft', reviewStatus: 'pending', reviewFlags: ['owner_review'],
        ...(kind === 'testimonials' ? { verificationStatus: 'unverified' } : {}),
        ...(kind === 'site_settings' ? { singletonKey: 'portfolio', schemaVersion: 1 } : {}),
      });
      if (kind === 'projects' && await repository.findOne(kind, { slug: record.slug })) {
        throw new ApiError(409, 'CONFLICT', 'Project slug is already in use.');
      }
      if (kind === 'site_settings' && await repository.findOne(kind, { singletonKey: 'portfolio' })) {
        throw new ApiError(409, 'CONFLICT', 'The settings singleton already exists.');
      }
      try { return await repository.insert(kind, record); } catch (error) { return conflict(error); }
    },
    async update(id, input, options) {
      const record = await load(id, options);
      const patch = parseInput(definition.input.partial(), input);
      if (!Object.keys(patch).length) throw new ApiError(422, 'VALIDATION_ERROR', 'At least one editable field is required.');
      // Validate the complete merged record, including type-specific skill fields.
      const flags = [...new Set([...record.reviewFlags, 'owner_review'])];
      return save(record, {
        ...patch, status: 'draft', reviewStatus: 'pending', reviewFlags: flags,
        ...(kind === 'testimonials' ? { verificationStatus: 'unverified' } : {}),
      });
    },
    async approve(id, options) {
      const { version, resolvedFlags } = parseInput(approvalInput, options);
      const record = await load(id, { version });
      definition.checkTransition?.('approve', record);
      const remaining = record.reviewFlags.filter((flag) => !resolvedFlags.includes(flag));
      if (remaining.length || (kind === 'projects' && (record.contentNote || record.projectLink === '#'))
        || (kind === 'testimonials' && record.verificationStatus !== 'verified')) {
        throw new ApiError(409, 'REVIEW_REQUIRED', 'Resolve content warnings and required verification before approval.');
      }
      return save(record, { reviewStatus: 'approved', reviewFlags: [], status: 'draft' });
    },
    async publish(id, options) {
      const record = await load(id, options);
      definition.checkTransition?.('publish', record);
      if (record.reviewStatus !== 'approved' || record.reviewFlags.length || record.hidden
        || (kind === 'testimonials' && record.verificationStatus !== 'verified')) {
        throw new ApiError(409, 'REVIEW_REQUIRED', 'Content must be approved, visible, and verified where required.');
      }
      return save(record, { ...definition.publicationFields?.(record), status: 'published' });
    },
    async unpublish(id, options) {
      const record = await load(id, options);
      definition.checkTransition?.('unpublish', record);
      return save(record, { status: 'draft', reviewStatus: 'pending' });
    },
    async reorder(id, sortOrder, options) { return service.update(id, { sortOrder: parseInput(order, sortOrder) }, options); },
    async archive(id, options) { return save(await load(id, options), { isDeleted: true, status: 'draft', reviewStatus: 'pending' }); },
  };
  if (kind === 'testimonials') {
    service.verify = async (id, options) => save(await load(id, options), { verificationStatus: 'verified', status: 'draft', reviewStatus: 'pending' });
  }
  if (kind === 'site_settings') delete service.reorder;
  return service;
}
