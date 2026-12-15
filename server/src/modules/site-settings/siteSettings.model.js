import mongoose from 'mongoose';
import { arrayField, contentSchema, stringField } from '../shared/model.js';
import { siteSettingsRecord } from './siteSettings.validation.js';

const nested = (fields) => new mongoose.Schema(fields, { _id: false, strict: 'throw' });
export function siteSettingsSchema() {
  const schema = contentSchema({
    singletonKey: { type: String, enum: ['portfolio'], required: true, immutable: true },
    schemaVersion: { type: Number, enum: [1], required: true },
    words: arrayField(nested({ text: stringField(100, true), imgPath: stringField(512, true) })),
    abilities: arrayField(nested({ title: stringField(200, true), desc: stringField(2000, true), imgPath: stringField(512, true) })),
    logoIconsList: arrayField(nested({ imgPath: stringField(512, true) })),
    counterItems: arrayField(nested({ value: { type: Number, required: true }, suffix: { type: String, maxlength: 20 }, label: stringField(200, true) })),
    techStackImgs: arrayField(nested({ name: stringField(200, true), imgPath: stringField(512, true) })),
    socialImgs: arrayField(nested({ name: stringField(100, true), url: stringField(2048, true), imgPath: stringField(512, true) })),
    navLinks: arrayField(nested({ name: stringField(100, true), link: stringField(200, true) })),
    hero: nested({ heading: stringField(1000), introduction: stringField(2000) }),
    about: nested({ title: stringField(200), body: stringField(10_000) }),
    resumeAsset: stringField(512), seo: nested({ title: stringField(200), description: stringField(500) }),
  }, siteSettingsRecord, { singleton: true });
  schema.index({ singletonKey: 1 }, { unique: true });
  return schema;
}
