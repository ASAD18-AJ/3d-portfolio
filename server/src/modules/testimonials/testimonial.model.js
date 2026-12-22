import { contentSchema, stringField } from '../shared/model.js';
import { testimonialRecord } from './testimonial.validation.js';

export function testimonialSchema() {
  const schema = contentSchema({
    name: stringField(200, true), mentions: stringField(200), review: stringField(5000, true), imgPath: stringField(512, true),
    role: stringField(200), company: stringField(200),
    verificationStatus: { type: String, enum: ['unverified', 'verified'], default: 'unverified', required: true },
  }, testimonialRecord);
  schema.index({ verificationStatus: 1, status: 1, reviewStatus: 1, hidden: 1, isDeleted: 1, sortOrder: 1, _id: 1 });
  return schema;
}
