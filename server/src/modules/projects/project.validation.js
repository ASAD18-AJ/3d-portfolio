import { z } from 'zod';
import { assetPath, httpUrl, optionalText, order, recordSchema, slug, text } from '../shared/validation.js';

const shape = {
  title: text(200), slug, category: z.enum(['professional', 'independent']),
  description: text(4000), longDescription: optionalText(20_000),
  tags: z.array(text(80)).max(30), imagePath: assetPath,
  projectLink: z.union([httpUrl, z.literal('#')]).optional(), githubLink: httpUrl.optional(),
  gallery: z.array(assetPath).max(30).optional(),
  featured: z.boolean().optional(),
  showcaseSlot: z.enum(['primary', 'secondary', 'tertiary']).nullable().optional(),
  mark: optionalText(40), caption: optionalText(500), contentNote: optionalText(4000),
  backgroundColor: optionalText(200),
  presentationVariant: z.enum(['dark', 'cream']).optional(),
  sourceId: z.union([text(100), z.number().int().nonnegative()]).optional(),
};
export const projectRecord = recordSchema(shape, (record) => !record.contentNote && record.projectLink !== '#'
  && (!record.showcaseSlot || record.category === 'professional'))
  .refine((record) => !record.showcaseSlot || record.category === 'professional', { path: ['showcaseSlot'] });
export const projectInput = z.object({ ...shape, hidden: z.boolean().optional(), sortOrder: order.optional() })
  .omit({ backgroundColor: true, sourceId: true }).extend({ projectLink: httpUrl.optional() }).strict();
export const projectPublicFields = ['title', 'slug', 'category', 'description', 'longDescription', 'tags', 'imagePath', 'projectLink', 'githubLink', 'gallery', 'featured', 'showcaseSlot', 'mark', 'caption', 'presentationVariant', 'sortOrder'];
