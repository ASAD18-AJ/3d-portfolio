import mongoose from 'mongoose';
import { arrayField, contentSchema, stringField } from '../shared/model.js';
import { projectRecord } from './project.validation.js';

export function projectSchema() {
  const schema = contentSchema({
    title: stringField(200, true), slug: stringField(120, true),
    category: { type: String, enum: ['professional', 'independent'], required: true },
    description: stringField(4000, true), longDescription: stringField(20_000),
    tags: arrayField(String), imagePath: stringField(512, true),
    projectLink: stringField(2048), githubLink: stringField(2048), gallery: arrayField(String),
    featured: Boolean, hidden: { type: Boolean, default: false, required: true },
    showcaseSlot: { type: String, enum: ['primary', 'secondary', 'tertiary', null] },
    mark: stringField(40), caption: stringField(500), contentNote: stringField(4000),
    backgroundColor: stringField(200), presentationVariant: { type: String, enum: ['dark', 'cream'] },
    sourceId: { type: mongoose.Schema.Types.Mixed, immutable: true },
  }, projectRecord);
  schema.index({ slug: 1 }, { unique: true });
  schema.index({ category: 1, status: 1, reviewStatus: 1, hidden: 1, isDeleted: 1, sortOrder: 1, _id: 1 });
  schema.index({ showcaseSlot: 1 }, { unique: true, partialFilterExpression: {
    category: 'professional', status: 'published', reviewStatus: 'approved', hidden: false, isDeleted: false,
    showcaseSlot: { $type: 'string' },
  } });
  return schema;
}
