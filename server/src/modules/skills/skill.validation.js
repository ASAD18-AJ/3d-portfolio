import { z } from 'zod';
import { assetPath, optionalText, order, recordSchema, text } from '../shared/validation.js';

const shape = {
  name: text(200), type: z.enum(['model', 'img', 'text']),
  modelPath: assetPath.refine((path) => path.startsWith('/models/') && /\.(glb|gltf)$/.test(path)).optional(),
  imgPath: assetPath.refine((path) => path.startsWith('/images/')).optional(),
  mark: optionalText(40), scale: z.number().finite().positive().max(10_000).optional(),
  rotation: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
  displayVariant: z.enum(['default', 'large-icon']).optional(), legacySize: optionalText(200),
};
export function validSkill(record) {
  if (record.type === 'model') return Boolean(record.modelPath) && !record.imgPath && !record.mark;
  if (record.type === 'img') return Boolean(record.imgPath) && !record.modelPath && !record.mark && record.scale === undefined && record.rotation === undefined;
  return Boolean(record.mark?.trim()) && !record.modelPath && !record.imgPath && record.scale === undefined && record.rotation === undefined;
}
export const skillRecord = recordSchema(shape).refine(validSkill, { path: ['type'], message: 'Skill fields must match its type.' });
export const skillInput = z.object({ ...shape, hidden: z.boolean().optional(), sortOrder: order.optional() }).omit({ legacySize: true }).strict();
export const skillPublicFields = ['name', 'type', 'modelPath', 'imgPath', 'mark', 'scale', 'rotation', 'displayVariant', 'sortOrder'];
