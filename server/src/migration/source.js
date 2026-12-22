import { createHash } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { contentDefinitions } from '../modules/content.js';
import { parseInput } from '../modules/shared/validation.js';

export async function loadPortfolioSource() {
  // This ESM file exports data only. Import evaluates Math.PI and ignores comments
  // without regex source parsing, JSX evaluation, a browser, or duplicated content.
  const source = await import(new URL('../../../src/constants/index.js', import.meta.url));
  return structuredClone(Object.fromEntries(Object.entries(source)));
}

export function slugify(value) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/\+/g, '-plus-').replace(/#/g, '-sharp-').replace(/&/g, '-and-')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function exactAssetExists(publicDirectory, asset) {
  // Check each filename's exact case even on case-insensitive Windows filesystems.
  const parts = asset.slice(1).split('/');
  if (!asset.startsWith('/') || parts.some((part) => !part || part === '..' || part === '.' || part.includes('\\'))) return false;
  let directory = publicDirectory;
  for (let index = 0; index < parts.length; index += 1) {
    let entries;
    try { entries = await readdir(directory, { withFileTypes: true }); } catch { return false; }
    const entry = entries.find((item) => item.name === parts[index]);
    if (!entry || (index < parts.length - 1 ? !entry.isDirectory() : !entry.isFile())) return false;
    directory += `/${entry.name}`;
  }
  return true;
}

function assetReferences(value, field = '') {
  if (typeof value === 'string') return value.startsWith('/') ? [{ path: value, field }] : [];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) => assetReferences(child, field ? `${field}.${key}` : key));
}

export async function buildMigrationPlan(source, {
  publicDirectory = fileURLToPath(new URL('../../../public/', import.meta.url)),
  assetExists = (path) => exactAssetExists(publicDirectory, path),
} = {}) {
  if (source.professionalWork.length !== 3) throw new Error('Source must have exactly three professional showcase mappings.');
  const records = [];
  const warnings = [];
  const conflicts = [];
  const missingAssets = [];
  const cache = new Map();

  async function add(kind, identity, data, original, sourceIndex, flags = []) {
    const recordFlags = new Set(['owner_review', ...flags]);
    const warn = (code, detail) => warnings.push({ kind, identity, code, ...detail });
    for (const reference of assetReferences(original)) {
      if (!cache.has(reference.path)) cache.set(reference.path, await assetExists(reference.path));
      if (!cache.get(reference.path)) {
        recordFlags.add('missing_asset');
        const mismatch = { kind, identity, ...reference };
        missingAssets.push(mismatch);
        warn('missing_asset', reference);
      }
    }
    if (flags.includes('content_conflict')) warn('content_conflict', { message: 'Existing title/content discrepancy must be resolved by the owner.' });
    if (flags.includes('unverified_endorsement')) warn('unverified_endorsement', { message: 'Existing endorsement is unconfirmed; retain as draft/unverified.' });
    if (data.projectLink === '#') {
      recordFlags.add('placeholder_url');
      warn('placeholder_url', { field: 'projectLink', value: '#' });
    }
    if (kind === 'site_settings') {
      original.counterItems.forEach((item, index) => {
        if (/client|retention/i.test(item.label)) {
          recordFlags.add('counter_claim');
          warn('counter_claim', { field: `counterItems.${index}`, label: item.label });
        }
      });
      original.socialImgs.forEach((item, index) => {
        const url = new URL(item.url);
        if (url.pathname === '/' && !url.search && !url.hash) {
          recordFlags.add('generic_social_url');
          warn('generic_social_url', { field: `socialImgs.${index}`, value: item.url });
        }
      });
    }
    const record = parseInput(contentDefinitions[kind].record, {
      ...data, status: 'draft', reviewStatus: 'pending', isDeleted: false,
      hidden: data.hidden ?? false, sortOrder: sourceIndex, sourceIndex,
      reviewFlags: [...recordFlags], migrationHash: createHash('sha256').update(JSON.stringify(original)).digest('hex'),
      ...(kind === 'site_settings' ? {} : { legacyKey: identity }),
    });
    records.push({ kind, identity, record });
  }

  for (const [index, item] of source.professionalWork.entries()) {
    const { id, ...data } = item;
    await add('projects', `professional:${id}`, {
      ...data, sourceId: id, slug: slugify(item.title), category: 'professional',
      showcaseSlot: ['primary', 'secondary', 'tertiary'][index],
    }, item, index);
  }
  for (const [index, item] of source.allProjects.entries()) {
    const { id, ...data } = item;
    const variant = { 'bg-[#1c1c21]': 'dark', 'bg-[#ffefdb]': 'cream' }[item.backgroundColor];
    await add('projects', `independent:${id}`, {
      ...data, sourceId: id, slug: slugify(item.title), category: 'independent',
      ...(variant ? { presentationVariant: variant } : {}),
    }, item, index, item.contentNote ? ['content_conflict'] : []);
  }
  for (const [index, item] of source.expCards.entries()) {
    const { date, ...data } = item;
    await add('experiences', `experience:${slugify(item.company)}:${slugify(item.title)}`, { ...data, dateDisplay: date }, item, index);
  }
  for (const [index, item] of source.techStackIcons.entries()) {
    const { size, ...data } = item;
    await add('skills', `skill:${slugify(item.name)}`, {
      ...data, ...(size ? { legacySize: size } : {}),
      ...(size === 'w-38 h-38' ? { displayVariant: 'large-icon' } : {}),
    }, item, index);
  }
  for (const [index, item] of source.testimonials.entries()) {
    await add('testimonials', `testimonial:${slugify(item.name)}`, { ...item, verificationStatus: 'unverified' }, item, index, ['unverified_endorsement']);
  }
  const settings = Object.fromEntries(['words', 'abilities', 'logoIconsList', 'counterItems', 'techStackImgs', 'socialImgs', 'navLinks'].map((key) => [key, source[key]]));
  await add('site_settings', 'portfolio', { ...settings, singletonKey: 'portfolio', schemaVersion: 1 }, settings, 0);

  const identities = new Set();
  const slugs = new Set();
  for (const { kind, identity, record } of records) {
    if (identities.has(`${kind}:${identity}`)) conflicts.push({ kind, identity, code: 'DUPLICATE_SOURCE_IDENTITY' });
    identities.add(`${kind}:${identity}`);
    if (kind === 'projects') {
      if (slugs.has(record.slug)) conflicts.push({ kind, identity, code: 'DUPLICATE_SOURCE_SLUG', slug: record.slug });
      slugs.add(record.slug);
    }
  }
  return {
    records, warnings, conflicts, missingAssets,
    sourceCounts: Object.fromEntries(Object.keys(contentDefinitions).map((kind) => [kind, records.filter((item) => item.kind === kind).length])),
  };
}
