import { projectSchema } from './projects/project.model.js';
import { projectInput, projectPublicFields, projectRecord } from './projects/project.validation.js';
import { experienceSchema } from './experiences/experience.model.js';
import { experienceInput, experiencePublicFields, experienceRecord } from './experiences/experience.validation.js';
import { skillSchema } from './skills/skill.model.js';
import { skillInput, skillPublicFields, skillRecord } from './skills/skill.validation.js';
import { testimonialSchema } from './testimonials/testimonial.model.js';
import { testimonialInput, testimonialPublicFields, testimonialRecord } from './testimonials/testimonial.validation.js';
import { siteSettingsSchema } from './site-settings/siteSettings.model.js';
import { siteSettingsInput, siteSettingsPublicFields, siteSettingsRecord } from './site-settings/siteSettings.validation.js';

export const contentDefinitions = {
  projects: { schema: projectSchema, input: projectInput, record: projectRecord, fields: projectPublicFields },
  experiences: { schema: experienceSchema, input: experienceInput, record: experienceRecord, fields: experiencePublicFields },
  skills: { schema: skillSchema, input: skillInput, record: skillRecord, fields: skillPublicFields },
  testimonials: { schema: testimonialSchema, input: testimonialInput, record: testimonialRecord, fields: testimonialPublicFields },
  site_settings: { schema: siteSettingsSchema, input: siteSettingsInput, record: siteSettingsRecord, fields: siteSettingsPublicFields },
};

export function createContentModels(connection) {
  return Object.fromEntries(Object.entries(contentDefinitions).map(([kind, definition]) => {
    const name = `Portfolio_${kind}`;
    return [kind, connection.models[name] ?? connection.model(name, definition.schema(), kind)];
  }));
}
