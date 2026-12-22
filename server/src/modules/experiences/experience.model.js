import { arrayField, contentSchema, stringField } from '../shared/model.js';
import { experienceRecord } from './experience.validation.js';

export function experienceSchema() {
  return contentSchema({
    company: stringField(200, true), title: stringField(200, true), location: stringField(300, true),
    dateDisplay: stringField(200, true), review: stringField(2000),
    imgPath: stringField(512, true), logoPath: stringField(512, true),
    responsibilities: arrayField(String), startDate: Date, endDate: Date,
  }, experienceRecord);
}
