export class ApiError extends Error {
  constructor(message, { status = 0, code, details, requestId } = {}) {
    super(message)
    Object.assign(this, { status, code, details, requestId })
  }
}

export function apiBase(origin, localOrigin, development) {
  if (!origin) return development ? `${new URL(localOrigin).protocol}//${new URL(localOrigin).hostname}:3000/api/v1/admin` : '/api/v1/admin'
  let url
  try { url = new URL(origin) } catch { throw new ApiError('Set VITE_ADMIN_API_ORIGIN to an HTTP(S) origin.') }
  if (url.origin !== origin || !['https:', 'http:'].includes(url.protocol) || (!development && url.protocol !== 'https:')) {
    throw new ApiError('Set VITE_ADMIN_API_ORIGIN to an exact origin. Production requires HTTPS.')
  }
  return `${url.origin}/api/v1/admin`
}

export function withQuery(path, params) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== ''))
  return `${path}?${query}`
}

export function createAdminApi({ base, onExpired, fetcher = fetch }) {
  let csrf
  let csrfRequest
  let generation = 0
  let authenticated = false

  function reset(active) {
    authenticated = active
    generation++
    csrf = undefined
    csrfRequest = undefined
  }

  async function request(path, { method = 'GET', body, token, signal } = {}) {
    let response
    try {
      response = await fetcher(`${base}${path}`, {
        method, credentials: 'include', cache: 'no-store', redirect: 'error', signal,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
          ...(token && { 'X-CSRF-Token': token }),
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      })
    } catch (error) {
      if (error.name === 'AbortError') throw error
      throw new ApiError('Could not reach the CMS API. Check the connection and allowed origin.')
    }
    const payload = await response.json().catch(() => null)
    if (!response.ok || payload?.success !== true) {
      throw new ApiError(payload?.error?.message || 'The CMS API returned an unexpected response.', {
        status: response.status, code: payload?.error?.code,
        details: payload?.error?.details, requestId: payload?.requestId,
      })
    }
    return payload
  }

  function tokenForSession() {
    if (csrf) return Promise.resolve(csrf)
    if (csrfRequest) return csrfRequest
    const stamp = generation
    csrfRequest = request('/auth/csrf').then(({ data }) => {
      if (!/^[A-Za-z0-9_-]{43}$/.test(data?.csrfToken)) throw new ApiError('The API did not provide a valid CSRF token.')
      if (stamp === generation) csrf = data.csrfToken
      return data.csrfToken
    }).finally(() => { if (stamp === generation) csrfRequest = undefined })
    return csrfRequest
  }

  async function authorized(path, options = {}) {
    if (!authenticated) throw new ApiError('Sign in to continue.', { status: 401 })
    const stamp = generation
    try {
      const token = options.method && options.method !== 'GET' ? await tokenForSession() : undefined
      if (stamp !== generation) throw new ApiError('The session changed. Open the action again.')
      return await request(path, { ...options, token })
    } catch (error) {
      if (stamp === generation && error.status === 401) {
        reset(false)
        onExpired()
      }
      if (stamp === generation && error.code === 'CSRF_INVALID') {
        csrf = undefined
        throw new ApiError('The security token expired. Review the action and try again.', error)
      }
      throw error
    }
  }

  return {
    async restore(signal) {
      const { data } = await request('/auth/me', { signal })
      if (!signal?.aborted) reset(true)
      return data
    },
    async login(body) {
      reset(false)
      const token = await tokenForSession()
      const { data } = await request('/auth/login', { method: 'POST', body, token })
      reset(true) // The next mutation acquires a token for the regenerated session.
      return data.owner
    },
    async logout() {
      await authorized('/auth/logout', { method: 'POST' })
      reset(false)
    },
    get: (path, signal) => authorized(path, { signal }),
    mutate: (path, method, body) => authorized(path, { method, body }),
  }
}
