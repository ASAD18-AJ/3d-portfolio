import { z } from 'zod';
import { assetPath, optionalText, order, recordSchema, text } from '../shared/validation.js';

const shape = {
  company: text(200), title: text(200), location: text(300), dateDisplay: text(200),
  review: optionalText(2000), imgPath: assetPath, logoPath: assetPath,
  responsibilities: z.array(text(4000)).min(1).max(50),
  startDate: z.date().nullable().optional(), endDate: z.date().nullable().optional(),
};
export const experienceRecord = recordSchema(shape).refine((record) => !record.startDate || !record.endDate || record.startDate <= record.endDate, { path: ['endDate'] });
export const experienceInput = z.object({ ...shape, hidden: z.boolean().optional(), sortOrder: order.optional() }).strict();
export const experiencePublicFields = [...Object.keys(shape), 'sortOrder'];
