import { ApiError } from '../../utils/ApiError.js';
import { contentDefinitions } from '../content.js';
import { settingsDTO } from '../site-settings/siteSettings.validation.js';
import { pick } from './validation.js';

export function publicFilter(kind) {
  return {
    status: 'published', reviewStatus: 'approved', hidden: false, isDeleted: false,
    reviewFlags: { $size: 0 },
    ...(kind === 'projects' ? { contentNote: { $in: [null, ''] } } : {}),
    ...(kind === 'testimonials' ? { verificationStatus: 'verified' } : {}),
  };
}

function dto(kind, record) {
  const data = kind === 'site_settings' ? settingsDTO(record) : pick(record, contentDefinitions[kind].fields);
  return { id: String(record._id), ...data };
}

export function createPublicContentService(repository) {
  return {
    async projects({ category, page, limit }) {
      const filter = { ...publicFilter('projects'), ...(category ? { category } : {}) };
      const [records, total] = await Promise.all([
        repository.list('projects', { filter, fields: contentDefinitions.projects.fields, skip: (page - 1) * limit, limit }),
        repository.count('projects', filter),
      ]);
      return { data: records.map((record) => dto('projects', record)), meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
    },
    async project(slug) {
      const record = await repository.findOne('projects', { ...publicFilter('projects'), slug }, { fields: contentDefinitions.projects.fields });
      if (!record) throw new ApiError(404, 'NOT_FOUND', 'Project not found.');
      return { data: dto('projects', record) };
    },
    async list(kind) {
      const records = await repository.list(kind, { filter: publicFilter(kind), fields: contentDefinitions[kind].fields, limit: 200 });
      return { data: records.map((record) => dto(kind, record)) };
    },
    async settings() {
      const record = await repository.findOne('site_settings', { ...publicFilter('site_settings'), singletonKey: 'portfolio' }, { fields: contentDefinitions.site_settings.fields });
      if (!record) throw new ApiError(404, 'NOT_FOUND', 'Published site settings not found.');
      return { data: dto('site_settings', record) };
    },
  };
}
