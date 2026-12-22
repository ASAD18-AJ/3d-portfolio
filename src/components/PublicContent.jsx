import React, { Component, Suspense, useState } from 'react'

export function ContentState({ resource, label, empty }) {
  if (!resource) return null
  if (resource.status === 'loading') return <p role="status" className="public-state">Loading {label}…</p>
  if (resource.status === 'error') return <div className="public-state" role="status">
    <p>{label[0].toUpperCase() + label.slice(1)} could not be loaded.</p>
    <button type="button" onClick={resource.retry}>Try again</button>
  </div>
  return empty ? <p className="public-state">{empty}</p> : null
}

export function SafeImage({ src, alt = '', className, ...props }) {
  const [failed, setFailed] = useState(null)
  if (!src || failed === src) {
    return <span className={`public-image-fallback ${className ?? ''}`} role={alt ? 'img' : undefined}
      aria-label={alt ? `${alt} · image unavailable` : undefined} aria-hidden={alt ? undefined : true} />
  }
  return <img {...props} src={src} alt={alt} className={className} onError={() => setFailed(src)} />
}

class ModelBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

const unavailableModel = <span className="public-model-fallback" role="img" aria-label="3D preview unavailable">3D preview unavailable</span>

export function ModelFallback({ modelPath, children, fallback = unavailableModel }) {
  if (!modelPath) return fallback
  return <ModelBoundary key={modelPath} fallback={fallback}>
    <Suspense fallback={<span className="public-model-fallback" role="status">Loading 3D preview…</span>}>{children}</Suspense>
  </ModelBoundary>
}
