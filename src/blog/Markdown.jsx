import React from 'react'
import ReactMarkdown from 'react-markdown'
import './markdown.css'

function safeUrl(value) {
  if (value.includes('\\') || [...value].some((character) => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127)) return undefined
  if (/^#[a-zA-Z0-9_-]+$/.test(value) || /^\/(?!\/)/.test(value)) return value
  try {
    const url = new URL(value)
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href
  } catch { return undefined }
}

export default function Markdown({ body }) {
  return <div className="portfolio-markdown">
    <ReactMarkdown skipHtml disallowedElements={['img']} urlTransform={safeUrl}>{body}</ReactMarkdown>
  </div>
}
