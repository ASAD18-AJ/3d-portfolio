const field = (key, label, options = {}) => ({ key, label, type: 'text', ...options })
const text = (key, label, max, optional = false) => field(key, label, { max, optional })
const area = (key, label, max, optional = true) => field(key, label, { type: 'textarea', max, optional })
const select = (key, label, choices, options) => field(key, label, { type: 'select', choices, ...options })
const pattern = (key, label, max, regex, hint, optional = false) => field(key, label, { max, regex, hint, optional })
const asset = (key, label, kind = 'asset', optional = false) => field(key, label, {
  type: kind, max: 512, optional,
  hint: kind === 'model' ? 'Local /models/ path ending in .glb or .gltf.' : 'Use an existing local asset path.',
})
const url = (key, label) => field(key, label, { type: 'url', max: 2048, optional: true })
const number = (key, label, min, max, options) => field(key, label, { type: 'number', min, max, ...options })
const list = (key, label, item, max, options) => field(key, label, { type: 'list', item, max, ...options })
const group = (key, label, fields, optional = false) => field(key, label, { type: 'group', fields, optional })
const visibility = [
  number('sortOrder', 'Sort order', 0, 100000, { integer: true, initial: 0 }),
  field('hidden', 'Hide from public view', { type: 'boolean', initial: false }),
]
const dateField = (key, label) => pattern(key, label, 50, /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)?$/, 'Use YYYY-MM-DD or a UTC ISO date and time.', true)
const skillKinds = {
  model: ['modelPath', 'scale', 'rotation'],
  img: ['imgPath'],
  text: ['mark'],
}
const skillGroup = Object.values(skillKinds).flat()

export const resources = {
  'blog-posts': {
    label: 'Blog posts', singular: 'article', title: 'title', secondary: 'slug', icon: 'drafts',
    description: 'Create, review and publish technical writing.',
    fields: [
      text('title', 'Title', 200),
      pattern('slug', 'Slug', 120, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens. Changing this changes the article URL.'),
      area('excerpt', 'Excerpt', 500, false),
      field('body', 'Markdown body', { type: 'textarea', max: 12000, rows: 14, hint: 'Use Markdown headings, lists, links and fenced code. Raw HTML and embedded images are unsupported.' }),
      asset('coverPath', 'Cover image path', 'image', true),
      list('tags', 'Tags', pattern('', 'Tag', 40, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens.'), 12),
      text('seoTitle', 'SEO title', 160, true), area('seoDescription', 'SEO description', 300),
      ...visibility,
    ],
  },
  projects: {
    label: 'Projects', singular: 'project', title: 'title', secondary: 'slug', icon: 'projects',
    description: 'Manage project details, presentation and showcase placement.',
    fields: [
      text('title', 'Title', 200),
      pattern('slug', 'Slug', 120, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens. Changing this changes the project URL.'),
      select('category', 'Category', ['professional', 'independent'], { initial: 'professional' }),
      asset('imagePath', 'Cover image path'),
      area('description', 'Short description', 4000, false), area('longDescription', 'Long description', 20000),
      list('tags', 'Tags', text('', 'Tag', 80), 30),
      url('projectLink', 'Project URL'), url('githubLink', 'GitHub URL'),
      list('gallery', 'Gallery', asset('', 'Image path'), 30, { optional: true }),
      select('showcaseSlot', 'Showcase slot', ['primary', 'secondary', 'tertiary'], { optional: true }),
      select('presentationVariant', 'Presentation', ['dark', 'cream'], { optional: true }),
      text('mark', 'Mark', 40, true), text('caption', 'Caption', 500, true),
      area('contentNote', 'Content conflict note', 4000),
      field('featured', 'Featured project', { type: 'boolean', optional: true }), ...visibility,
    ],
  },
  experiences: {
    label: 'Experiences', singular: 'experience', title: 'title', secondary: 'company', icon: 'experiences',
    description: 'Maintain roles, dates and responsibilities across your work history.',
    fields: [
      text('title', 'Role title', 200), text('company', 'Company', 200), text('location', 'Location', 300),
      text('dateDisplay', 'Display dates', 200), dateField('startDate', 'Start date'), dateField('endDate', 'End date'),
      asset('imgPath', 'Image path'), asset('logoPath', 'Logo path'),
      list('responsibilities', 'Responsibilities', area('', 'Responsibility', 4000, false), 50, { min: 1 }),
      area('review', 'Review', 2000), ...visibility,
    ],
  },
  skills: {
    label: 'Skills', singular: 'skill', title: 'name', secondary: 'type', icon: 'skills',
    description: 'Manage technologies and their text, image or 3D presentation.',
    fields: [
      text('name', 'Name', 200), select('type', 'Type', ['model', 'img', 'text'], { initial: 'text' }),
      asset('modelPath', '3D model path', 'model', true), asset('imgPath', 'Image path', 'image', true),
      text('mark', 'Text mark', 40, true), number('scale', 'Model scale', 0, 10000, { positive: true, optional: true }),
      field('rotation', 'Rotation (X, Y, Z)', { type: 'rotation', optional: true }),
      select('displayVariant', 'Display variant', ['default', 'large-icon'], { optional: true }), ...visibility,
    ],
  },
  testimonials: {
    label: 'Testimonials', singular: 'testimonial', title: 'name', secondary: 'company', icon: 'testimonials',
    description: 'Review endorsements and verify attribution before publishing.',
    fields: [
      text('name', 'Name', 200), text('role', 'Role', 200, true), text('company', 'Company', 200, true),
      text('mentions', 'Mentions', 200, true), asset('imgPath', 'Portrait path'),
      area('review', 'Testimonial', 5000, false), ...visibility,
    ],
  },
  'site-settings': {
    label: 'Site settings', singular: 'site settings', icon: 'settings',
    description: 'Manage shared site copy, navigation, assets and links.',
    fields: [
      group('hero', 'Hero', [area('heading', 'Heading', 1000), area('introduction', 'Introduction', 2000)], true),
      group('about', 'About', [text('title', 'Title', 200, true), area('body', 'Body', 10000)], true),
      group('seo', 'Search metadata', [text('title', 'Title', 200, true), area('description', 'Description', 500)], true),
      pattern('resumeAsset', 'Résumé path', 512, /^\/[a-zA-Z0-9_-]+\.pdf$/, 'Use a root-level PDF path such as /resume.pdf.', true),
      list('words', 'Hero words', group('', 'Word', [text('text', 'Text', 100), asset('imgPath', 'Image path')]), 50),
      list('abilities', 'Abilities', group('', 'Ability', [text('title', 'Title', 200), area('desc', 'Description', 2000, false), asset('imgPath', 'Image path')]), 50),
      list('logoIconsList', 'Logo strip', group('', 'Logo', [asset('imgPath', 'Image path')]), 100),
      list('counterItems', 'Counters', group('', 'Counter', [
        text('label', 'Label', 200), number('value', 'Value', 0, 1e9), field('suffix', 'Suffix', { max: 20, allowEmpty: true }),
      ]), 30),
      list('techStackImgs', 'Technology images', group('', 'Technology', [text('name', 'Name', 200), asset('imgPath', 'Image path')]), 100),
      list('socialImgs', 'Social links', group('', 'Profile', [text('name', 'Name', 100), { ...url('url', 'Profile URL'), optional: false }, asset('imgPath', 'Image path')]), 30),
      list('navLinks', 'Navigation links', group('', 'Link', [
        text('name', 'Name', 100), pattern('link', 'Section anchor', 200, /^#[a-zA-Z][\w-]*$/, 'Use an anchor such as #contact.'),
      ]), 30),
    ],
  },
}

export const humanize = (value) => String(value ?? '').replace(/[_-]/g, ' ').replace(/^./, (letter) => letter.toUpperCase())
export const formatDate = (value) => value ? new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—'
export const same = (first, second) => JSON.stringify(first) === JSON.stringify(second)

export function visibleFields(kind, values) {
  return resources[kind].fields.filter(({ key }) =>
    kind !== 'skills' || !skillGroup.includes(key) || skillKinds[values.type]?.includes(key))
}

export function initialValue(descriptor) {
  if (descriptor.initial !== undefined) return descriptor.initial
  if (descriptor.optional) return undefined
  if (descriptor.type === 'group') return initialFields(descriptor.fields)
  if (descriptor.type === 'list') return []
  return ''
}

function initialFields(fields, record) {
  return Object.fromEntries(fields.map((descriptor) => [
    descriptor.key, record ? record[descriptor.key] : initialValue(descriptor),
  ]))
}

export const formValues = (kind, record) => initialFields(resources[kind].fields, record)

export function changeField(kind, values, name, value) {
  const next = { ...values, [name]: value }
  if (kind === 'skills' && name === 'type') {
    for (const key of skillGroup) {
      if (!skillKinds[value].includes(key)) next[key] = undefined
    }
  }
  return next
}

function acceptableUrl(value) {
  try {
    const urlValue = new URL(value)
    return ['http:', 'https:'].includes(urlValue.protocol) && !urlValue.username && !urlValue.password && !urlValue.hostname.includes('*')
  } catch { return false }
}

function normalize(descriptor, value, errors, path) {
  const fail = (message) => { errors[path] = message; return undefined }
  const { type, optional, min, max, integer, positive, regex, hint, allowEmpty } = descriptor
  if (value == null || (typeof value === 'string' && !value.trim() && !allowEmpty)) {
    return optional ? undefined : fail('This field is required.')
  }
  if (type === 'boolean') return Boolean(value)
  if (type === 'group') {
    return Object.fromEntries(descriptor.fields.map((child) => [child.key, normalize(child, value[child.key], errors, `${path}.${child.key}`)]))
  }
  if (type === 'list') {
    if (value.length < (min ?? 0) || value.length > max) return fail(`Add ${min ?? 0} to ${max} items.`)
    return value.map((item, index) => normalize(descriptor.item, item, errors, `${path}.${index}`))
  }
  if (type === 'rotation') {
    if (value.length !== 3 || value.some((item) => item === '' || !Number.isFinite(Number(item)))) return fail('Enter three numeric axes.')
    return value.map(Number)
  }
  if (type === 'number') {
    const numeric = Number(value)
    if (!Number.isFinite(numeric) || numeric < min || numeric > max || (integer && !Number.isInteger(numeric)) || (positive && numeric <= 0)) {
      return fail(`Enter ${integer ? 'a whole number' : 'a number'} between ${min} and ${max}${positive ? ', greater than zero' : ''}.`)
    }
    return numeric
  }
  if (type === 'select') return descriptor.choices.includes(value) ? value : fail('Select a valid option.')
  if (value.length > max) return fail(`Use at most ${max.toLocaleString()} characters.`)
  if (regex && !regex.test(value)) return fail(hint)
  if (type === 'url' && !acceptableUrl(value)) return fail('Enter a complete HTTP or HTTPS URL without credentials.')
  if (['asset', 'image', 'model'].includes(type)) {
    const validPath = /^\/(images|models)\/[a-zA-Z0-9_./ -]+$/.test(value) && !value.includes('//') && !value.split('/').some((part) => ['.', '..'].includes(part))
    if (!validPath || (type === 'image' && !value.startsWith('/images/')) || (type === 'model' && !/^\/models\/.*\.(glb|gltf)$/.test(value))) {
      return fail(hint)
    }
  }
  return value
}

export function contentPayload(kind, values, record) {
  const data = {}
  const errors = {}
  for (const descriptor of resources[kind].fields) {
    const { key } = descriptor
    if (record && same(values[key], record[key])) continue
    const value = normalize(descriptor, values[key], errors, key)
    if (record && !same(value, record[key])) data[key] = value ?? null
    if (!record && value !== undefined) data[key] = value
  }
  if (kind === 'projects' && values.showcaseSlot && values.category !== 'professional') {
    errors.showcaseSlot = 'Showcase slots require a professional project.'
  }
  if (kind === 'skills') {
    const required = skillKinds[values.type]?.[0]
    if (required && !values[required]?.trim()) errors[required] = 'This field is required for the selected type.'
  }
  if (kind === 'experiences') {
    const start = Date.parse(values.startDate)
    const end = Date.parse(values.endDate)
    if (values.startDate && !Number.isFinite(start)) errors.startDate = 'Enter a valid date.'
    if (values.endDate && (!Number.isFinite(end) || start > end)) errors.endDate = 'Enter a valid date on or after the start date.'
  }
  return { data, errors }
}
