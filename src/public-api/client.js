export class PublicApiError extends Error {
  constructor(message, status = 0, code, details) {
    super(message)
    Object.assign(this, { status, code, details })
  }
}

export function publicApiBase(origin, pageOrigin, development) {
  if (!origin) {
    if (!development) return '/api/v1'
    const page = new URL(pageOrigin)
    page.port = '3000'
    return `${page.origin}/api/v1`
  }
  const url = new URL(origin)
  if (url.origin !== origin || !['https:', 'http:'].includes(url.protocol) || (!development && url.protocol !== 'https:')) {
    throw new PublicApiError('Invalid public API origin.')
  }
  return `${url.origin}/api/v1`
}

export function createPublicClient({ base, fetcher = fetch }) {
  async function request(path, { body, signal } = {}) {
    const timeout = AbortSignal.timeout(body ? 25000 : 8000)
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
    const response = await fetcher(`${base}${path}`, {
      method: body ? 'POST' : 'GET',
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: combined,
      headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) },
      ...(body && { body: JSON.stringify(body) }),
    })
    const result = await response.json().catch(() => null)
    if (!response.ok) throw new PublicApiError('The API could not complete the request.', response.status, result?.error?.code, result?.error?.details)
    if (result?.success !== true || !Object.hasOwn(result, 'data')) throw new PublicApiError('Unexpected API response.')
    if (body && (response.status !== 202 || typeof result.data?.message !== 'string' || !result.data.message.trim())) {
      throw new PublicApiError('Unexpected contact response.')
    }
    return result
  }

  async function projects(category, signal) {
    if (category !== 'professional' && category !== 'independent') throw new PublicApiError('Invalid project category.')
    const rows = []
    for (let page = 1; page <= 20; page++) {
      const { data, meta } = await request(`/projects?category=${category}&page=${page}&limit=50`, { signal })
      if (!Array.isArray(data) || meta?.page !== page || meta?.limit !== 50 ||
        !Number.isSafeInteger(meta.total) || meta.total < 0 || meta.totalPages !== Math.ceil(meta.total / 50)) {
        throw new PublicApiError('Unexpected project pagination.')
      }
      rows.push(...data)
      if (page >= meta.totalPages) return rows
    }
    throw new PublicApiError('Project list exceeds the public page capacity.')
  }

  return {
    projects,
    async blog(page, tag, signal, limit = 12) {
      const query = new URLSearchParams({ page, limit, ...(tag && { tag }) })
      const { data, meta } = await request(`/blog-posts?${query}`, { signal })
      if (!Array.isArray(data) || meta?.page !== page || meta.limit !== limit || !Number.isSafeInteger(meta.total) ||
        meta.total < 0 || meta.totalPages !== Math.ceil(meta.total / limit)) throw new PublicApiError('Invalid blog response.')
      return { data, meta }
    },
    async article(slug, signal) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 120) throw new PublicApiError('Article not found.', 404)
      return (await request(`/blog-posts/${slug}`, { signal })).data
    },
    async resume(signal) {
      const { data } = await request('/resume', { signal })
      if (typeof data?.available !== 'boolean') throw new PublicApiError('Invalid résumé response.')
      return data.available ? { ...data, href: `${base}/resume/download` } : data
    },
    async read(resource, signal) {
      if (!['experiences', 'skills', 'testimonials', 'site-settings'].includes(resource)) throw new PublicApiError('Invalid public resource.')
      try { return (await request(`/${resource}`, { signal })).data }
      catch (error) {
        if (resource === 'site-settings' && error.status === 404 && error.code === 'NOT_FOUND') return null
        throw error
      }
    },
    async contact(body, signal) { return (await request('/contact', { body, signal })).data },
  }
}
