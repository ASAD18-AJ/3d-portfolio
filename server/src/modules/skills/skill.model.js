import { arrayField, contentSchema, stringField } from '../shared/model.js';
import { skillRecord } from './skill.validation.js';

export function skillSchema() {
  return contentSchema({
    name: stringField(200, true), type: { type: String, enum: ['model', 'img', 'text'], required: true },
    modelPath: stringField(512), imgPath: stringField(512), mark: stringField(40),
    scale: { type: Number, min: Number.MIN_VALUE, max: 10_000 }, rotation: arrayField(Number),
    displayVariant: { type: String, enum: ['default', 'large-icon'] }, legacySize: stringField(200),
  }, skillRecord);
}
