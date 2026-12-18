import React from 'react'
import { client, usePublicRequest } from '../public-api/usePortfolio'

const load = (signal) => client().resume(signal)

export default function ResumeDownload({ legacyPath }) {
  const resource = usePublicRequest(load)
  if (resource.status === 'loading') return <p className="text-blue-50" role="status">Checking résumé…</p>
  const fallback = resource.status === 'error' ? legacyPath : undefined
  const href = resource.data?.href || fallback
  if (!href && resource.data?.reason === 'hidden') return null
  if (!href) return <p className="text-blue-50 relative z-20" role="status">
    Résumé unavailable. <button type="button" className="underline" onClick={resource.retry}>Try again</button>
  </p>
  return <a href={href} download
    className="relative z-20 w-fit inline-flex items-center gap-3 rounded-lg border border-white-50/40 bg-black-100 px-5 py-3 text-white-50 font-semibold hover:bg-black-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white-50">
    <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4" />
    </svg>
    Download Resume <span className="text-sm font-normal text-blue-50">PDF</span>
  </a>
}
