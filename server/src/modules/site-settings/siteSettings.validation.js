import { z } from 'zod';
import { assetPath, httpUrl, optionalText, recordSchema, text } from '../shared/validation.js';
import { pick } from '../shared/validation.js';

const image = z.object({ imgPath: assetPath }).strict();
const shape = {
  singletonKey: z.literal('portfolio'), schemaVersion: z.literal(1),
  words: z.array(z.object({ text: text(100), imgPath: assetPath }).strict()).max(50),
  abilities: z.array(z.object({ title: text(200), desc: text(2000), imgPath: assetPath }).strict()).max(50),
  logoIconsList: z.array(image).max(100),
  counterItems: z.array(z.object({ value: z.number().finite().nonnegative().max(1e9), suffix: z.string().max(20), label: text(200) }).strict()).max(30),
  techStackImgs: z.array(z.object({ name: text(200), imgPath: assetPath }).strict()).max(100),
  socialImgs: z.array(z.object({ name: text(100), url: httpUrl, imgPath: assetPath }).strict()).max(30),
  navLinks: z.array(z.object({ name: text(100), link: z.string().max(200).regex(/^#[a-zA-Z][\w-]*$/) }).strict()).max(30),
  hero: z.object({ heading: optionalText(1000), introduction: optionalText(2000) }).strict().optional(),
  about: z.object({ title: optionalText(200), body: optionalText(10_000) }).strict().optional(),
  resumeAsset: z.string().max(512).regex(/^\/[a-zA-Z0-9_-]+\.pdf$/).optional(),
  seo: z.object({ title: optionalText(200), description: optionalText(500) }).strict().optional(),
};
export const siteSettingsRecord = recordSchema(shape);
export const siteSettingsInput = z.object(shape).omit({ singletonKey: true, schemaVersion: true }).strict();
export const siteSettingsPublicFields = Object.keys(shape).filter((field) => field !== 'singletonKey');

export function settingsDTO(record) {
  // Nested allowlists also strip unexpected fields from old or manually written data.
  const publicSchema = z.object(shape).omit({ singletonKey: true });
  const nestedInput = Object.fromEntries(siteSettingsPublicFields.filter((key) => record[key] !== undefined).map((key) => [key, record[key]]));
  const arrays = {
    words: ['text', 'imgPath'], abilities: ['title', 'desc', 'imgPath'], logoIconsList: ['imgPath'],
    counterItems: ['value', 'suffix', 'label'], techStackImgs: ['name', 'imgPath'],
    socialImgs: ['name', 'url', 'imgPath'], navLinks: ['name', 'link'],
  };
  for (const [key, fields] of Object.entries(arrays)) nestedInput[key] = record[key]?.map((item) => pick(item, fields));
  for (const [key, fields] of Object.entries({ hero: ['heading', 'introduction'], about: ['title', 'body'], seo: ['title', 'description'] })) {
    if (nestedInput[key]) nestedInput[key] = pick(nestedInput[key], fields);
  }
  return publicSchema.parse(nestedInput);
}
