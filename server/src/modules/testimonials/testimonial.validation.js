import { z } from 'zod';
import { assetPath, optionalText, order, recordSchema, text } from '../shared/validation.js';

const shape = {
  name: text(200), mentions: optionalText(200), review: text(5000), imgPath: assetPath,
  role: optionalText(200), company: optionalText(200),
  verificationStatus: z.enum(['unverified', 'verified']).default('unverified'),
};
export const testimonialRecord = recordSchema(shape, (record) => record.verificationStatus === 'verified');
export const testimonialInput = z.object({ ...shape, hidden: z.boolean().optional(), sortOrder: order.optional() }).omit({ verificationStatus: true }).strict();
export const testimonialPublicFields = ['name', 'mentions', 'review', 'imgPath', 'role', 'company', 'sortOrder'];
