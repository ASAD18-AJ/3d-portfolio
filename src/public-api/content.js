import { PublicApiError } from './client.js'

const object = (value) => value && typeof value === 'object' && !Array.isArray(value)
const text = (value) => typeof value === 'string' && value.trim() ? value : undefined
const strings = (value) => Array.isArray(value) ? value.map(text).filter(Boolean) : []

export function localAsset(path, folder = 'images') {
  if (typeof path !== 'string' || !/^\/(images|models)\/[a-zA-Z0-9_./ -]+$/.test(path) ||
    !path.startsWith(`/${folder}/`) || path.includes('//') || path.split('/').some((piece) => piece === '.' || piece === '..')) return undefined
  return path
}

export function safeLink(value) {
  if (!text(value)) return undefined
  try {
    const url = new URL(value)
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.hostname.includes('*')) return url.href
  } catch { return undefined }
}

function mayRender(row) {
  return [
    ['status', 'published'], ['reviewStatus', 'approved'], ['hidden', false], ['isDeleted', false],
  ].every(([key, expected]) => !(key in row) || row[key] === expected) &&
    (!('reviewFlags' in row) || (Array.isArray(row.reviewFlags) && row.reviewFlags.length === 0))
}

function list(value, map) {
  if (!Array.isArray(value)) throw new PublicApiError('Invalid content list.')
  const rows = []
  const ids = new Set()
  let invalid = 0
  for (const row of value) {
    if (object(row) && (!mayRender(row) || row.contentNote)) continue
    const mapped = object(row) && text(row.id) && map(row)
    if (!mapped) { invalid++; continue }
    if (!ids.has(mapped.id)) { ids.add(mapped.id); rows.push(mapped) }
  }
  if (invalid && !rows.length) throw new PublicApiError('Invalid published content.')
  return rows
}

export const projectsView = (data, category) => list(data, (row) =>
  row.category === category && text(row.title) && text(row.description) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug ?? '') ? {
    id: row.id, slug: row.slug, title: row.title, description: row.description, longDescription: text(row.longDescription),
    imagePath: localAsset(row.imagePath), projectLink: safeLink(row.projectLink), tags: strings(row.tags),
    featured: row.featured === true, showcaseSlot: row.showcaseSlot, mark: text(row.mark), caption: text(row.caption),
    presentationVariant: ['cream', 'dark'].includes(row.presentationVariant) ? row.presentationVariant : undefined,
  } : null)

export function showcaseView(rows) {
  const positions = ['primary', 'secondary', 'tertiary'].map((slot) => rows.find((row) => row.showcaseSlot === slot))
  const used = new Set(positions.filter(Boolean))
  const available = rows.filter((row) => !used.has(row))
  return { slots: positions.map((row) => row ?? available.shift()), overflow: available }
}

export const experiencesView = (data) => list(data, (row) => text(row.title) && text(row.company) ? {
  id: row.id, title: row.title, company: row.company, location: text(row.location), date: text(row.dateDisplay),
  review: text(row.review), imgPath: localAsset(row.imgPath), logoPath: localAsset(row.logoPath),
  responsibilities: strings(row.responsibilities),
} : null)

export const skillsView = (data) => list(data, (row) => text(row.name) && ['model', 'img', 'text'].includes(row.type) ? {
  id: row.id, name: row.name, type: row.type, mark: text(row.mark), imgPath: localAsset(row.imgPath),
  modelPath: /\.(glb|gltf)$/.test(row.modelPath) ? localAsset(row.modelPath, 'models') : undefined,
  scale: Number.isFinite(row.scale) && row.scale > 0 && row.scale <= 10000 ? row.scale : undefined,
  rotation: Array.isArray(row.rotation) && row.rotation.length === 3 && row.rotation.every(Number.isFinite) ? row.rotation : undefined,
  size: row.displayVariant === 'large-icon' ? 'w-38 h-38' : undefined,
} : null)

export const testimonialsView = (data) => list(
  Array.isArray(data) ? data.filter((row) => !(object(row) && 'verificationStatus' in row && row.verificationStatus !== 'verified')) : data,
  (row) => text(row.name) && text(row.review) ? {
    id: row.id, name: row.name, review: row.review, mentions: text(row.mentions), role: text(row.role),
    company: text(row.company), imgPath: localAsset(row.imgPath),
  } : null,
)

const entries = (value, map) => Array.isArray(value) ? value.filter(object).map(map).filter(Boolean) : []
const anchors = new Set(['#hero', '#work', '#projects', '#experience', '#skills', '#testimonials', '#contact'])

export function settingsView(value) {
  if (value === null || (object(value) && !mayRender(value))) return null
  if (!object(value) || !text(value.id) || value.schemaVersion !== 1) throw new PublicApiError('Invalid site settings.')
  const about = { title: text(value.about?.title), body: text(value.about?.body) }
  return {
    hero: { heading: text(value.hero?.heading), introduction: text(value.hero?.introduction) },
    about,
    seo: { title: text(value.seo?.title), description: text(value.seo?.description) },
    resumeAsset: typeof value.resumeAsset === 'string' && /^\/[a-zA-Z0-9_-]+\.pdf$/.test(value.resumeAsset) ? value.resumeAsset : undefined,
    words: entries(value.words, (row) => text(row.text) && { text: row.text, imgPath: localAsset(row.imgPath) }),
    logoIconsList: entries(value.logoIconsList, (row) => localAsset(row.imgPath) && { imgPath: row.imgPath }),
    abilities: entries(value.abilities, (row) => text(row.title) && text(row.desc) && { title: row.title, desc: row.desc, imgPath: localAsset(row.imgPath) }),
    counterItems: entries(value.counterItems, (row) => text(row.label) && Number.isFinite(row.value) && row.value >= 0 && row.value <= 1e9 &&
      { label: row.label, value: row.value, suffix: text(row.suffix) }),
    socialImgs: entries(value.socialImgs, (row) => {
      const url = safeLink(row.url)
      return text(row.name) && url && !/^\/*$/.test(new URL(url).pathname) && { name: row.name, url, imgPath: localAsset(row.imgPath) }
    }),
    navLinks: entries(value.navLinks, (row) => text(row.name) && (anchors.has(row.link) || (row.link === '#about' && about.body)) &&
      { name: row.name, link: row.link }),
  }
}
