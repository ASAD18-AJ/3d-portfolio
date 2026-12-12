import mongoose from 'mongoose';
import { pick } from './validation.js';

export const stringField = (maxlength, required = false) => ({ type: String, maxlength, required });
export const arrayField = (type) => ({ type: [type], default: undefined });

export function contentSchema(fields, validator, { singleton = false } = {}) {
  const schema = new mongoose.Schema({
    status: { type: String, enum: ['draft', 'published'], default: 'draft', required: true },
    reviewStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', required: true },
    hidden: { type: Boolean, default: false, required: true },
    isDeleted: { type: Boolean, default: false, required: true },
    sortOrder: { type: Number, min: 0, max: 100_000, default: 0, required: true },
    reviewFlags: { type: [String], default: [] },
    legacyKey: { ...stringField(200), immutable: true },
    sourceIndex: { type: Number, min: 0, max: 100_000, immutable: true },
    migrationHash: { ...stringField(64), immutable: true },
    ...fields,
  }, {
    timestamps: true,
    optimisticConcurrency: true,
    strict: 'throw',
    autoCreate: false,
    autoIndex: false,
    bufferCommands: false,
  });
  schema.path('status').validate(function () {
    return validator.safeParse(pick(this.toObject(), Object.keys(validator.shape))).success;
  }, 'Content validation or publication requirements failed.');
  if (!singleton) {
    schema.index({ legacyKey: 1 }, { unique: true, partialFilterExpression: { legacyKey: { $type: 'string' } } });
    schema.index({ status: 1, reviewStatus: 1, hidden: 1, isDeleted: 1, sortOrder: 1, _id: 1 });
  }
  return schema;
}
