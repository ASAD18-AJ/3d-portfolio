import { useEffect, useState } from 'react'
import { createPublicClient, publicApiBase } from './client.js'
import { experiencesView, projectsView, settingsView, skillsView, testimonialsView } from './content.js'

export function client() {
  return createPublicClient({
    base: publicApiBase(import.meta.env.VITE_PUBLIC_API_ORIGIN, window.location.origin, import.meta.env.DEV),
  })
}

const reads = {
  professional: async (signal) => projectsView(await client().projects('professional', signal), 'professional'),
  independent: async (signal) => projectsView(await client().projects('independent', signal), 'independent'),
  experiences: async (signal) => experiencesView(await client().read('experiences', signal)),
  skills: async (signal) => skillsView(await client().read('skills', signal)),
  testimonials: async (signal) => testimonialsView(await client().read('testimonials', signal)),
  settings: async (signal) => settingsView(await client().read('site-settings', signal)),
}

export function usePublicRequest(load, enabled = true) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    // Skip the first StrictMode effect if React has already cleaned it up.
    queueMicrotask(async () => {
      if (controller.signal.aborted) return
      try {
        const data = await load(controller.signal)
        if (!controller.signal.aborted) setResult({ attempt, status: 'ready', data })
      } catch (error) {
        if (!controller.signal.aborted) setResult({ attempt, status: 'error', error })
      }
    })
    return () => controller.abort()
  }, [attempt, enabled, load])

  return {
    ...(result?.attempt === attempt ? result : { status: 'loading' }),
    retry: () => setAttempt((value) => value + 1),
  }
}

export function usePortfolio(enabled) {
  return {
    professional: usePublicRequest(reads.professional, enabled),
    independent: usePublicRequest(reads.independent, enabled),
    experiences: usePublicRequest(reads.experiences, enabled),
    skills: usePublicRequest(reads.skills, enabled),
    testimonials: usePublicRequest(reads.testimonials, enabled),
    settings: usePublicRequest(reads.settings, enabled),
  }
}
