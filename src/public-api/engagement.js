import { useEffect } from 'react'
import { publicApiBase } from './client.js'

let homeQueued = false
const lastClicks = new Map()

function emit(payload) {
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true) return
  try {
    const base = publicApiBase(import.meta.env.VITE_PUBLIC_API_ORIGIN, window.location.origin, import.meta.env.DEV)
    void fetch(`${base}/analytics/events`, {
      method: 'POST', credentials: 'omit', keepalive: true, redirect: 'error',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    }).catch(() => {})
  } catch { /* Metrics must never block portfolio use. */ }
}

export function useHomeEvent() {
  useEffect(() => {
    if (window.location.pathname !== '/' || homeQueued) return
    homeQueued = true
    emit({ type: 'home_view' })
  }, [])
}

export function projectLinkClick(slug) {
  if (!slug) return
  const now = Date.now()
  if (now - (lastClicks.get(slug) ?? 0) < 1500) return
  lastClicks.set(slug, now)
  emit({ type: 'project_link_click', slug })
}
