import React, { useEffect, useId, useRef } from 'react'
import { formatDate, humanize } from './content.js'

const paths = {
  brand: 'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
  overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  projects: 'M3 7h7l2 2h9v11H3zM3 7V4h7l2 2h8v3',
  experiences: 'M3 7h18v13H3zM8 7V4h8v3M3 12h18M10 12v3h4v-3',
  skills: 'm12 2 10 6-10 6L2 8l10-6ZM2 12l10 6 10-6M2 16l10 6 10-6',
  testimonials: 'M3 4h18v13H9l-6 4V4Zm5 5v3m5-3v3',
  settings: 'M4 7h16M4 17h16M8 4v6M16 14v6',
  inbox: 'M3 4h18v16H3zM3 13h5l2 3h4l2-3h5',
  panel: 'M3 4h18v16H3zM9 4v16',
  menu: 'M4 6h16M4 12h16M4 18h16',
  logout: 'M10 4H4v16h6m4-12 4 4-4 4m-5-4h9',
  external: 'M13 4h7v7m0-7-9 9M10 5H4v15h15v-6',
  plus: 'M12 5v14M5 12h14',
  check: 'm4 12 5 5L20 6',
  review: 'M12 3 2 20h20L12 3Zm0 6v4m0 3h.01',
  drafts: 'M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h5',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  close: 'm5 5 14 14M19 5 5 19',
}

export function Icon({ name, size = 19 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name] ?? paths.drafts} />
  </svg>
}

export function Heading({ title, children, action }) {
  return <div className="a-heading">
    <div><h1>{title}</h1>{children && <p>{children}</p>}</div>
    {action}
  </div>
}

export function Badge({ value }) {
  return <span className={`a-badge a-badge-${value}`}><i />{humanize(value)}</span>
}

export function Loading({ label = 'Loading', cards = false }) {
  return <div className={cards ? 'a-loading a-cards' : 'a-loading'} role="status" aria-label={label}>
    {Array.from({ length: cards ? 8 : 4 }, (_, index) => <span key={index} />)}
  </div>
}

export function ErrorBox({ error, retry }) {
  if (!error) return null
  return <div className="a-alert a-error" role="alert">
    <div>
      {error.message}
      {error.details?.length > 0 && <ul>{error.details.map(({ field, code }, index) =>
        <li key={index}>{field ? `${field} · ` : ''}{humanize(code)}</li>)}</ul>}
      {error.requestId && <small>Request ID {error.requestId}</small>}
    </div>
    {retry && <button type="button" className="a-button" onClick={retry}>Try again</button>}
  </div>
}

export function Empty({ title, children }) {
  return <div className="a-empty"><span className="a-icon"><Icon name="inbox" /></span><h2>{title}</h2>{children && <p>{children}</p>}</div>
}

export function Filter({ label, value, values, onChange }) {
  return <label className="a-filter"><span>{label}</span>
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      {values.map((option) => {
        const [key, title] = Array.isArray(option) ? option : [option, humanize(option)]
        return <option key={key} value={key}>{title}</option>
      })}
    </select>
  </label>
}

export function Table({ label, columns, rows, rowKey = (row) => row.id }) {
  return <div className="a-table-scroll" tabIndex={0} role="region" aria-label={label}>
    <table className="a-table" aria-label={label}>
      <thead><tr>{columns.map(({ label }) => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{rows.map((row) => <tr key={rowKey(row)}>{columns.map(({ label, cell }) =>
        <td key={label}>{cell(row)}</td>)}</tr>)}</tbody>
    </table>
  </div>
}

export function Pagination({ meta, onPage }) {
  const last = Math.min(meta.totalPages || 1, 1000)
  return <div className="a-pagination">
    <span>{meta.total.toLocaleString()} {meta.total === 1 ? 'result' : 'results'} · Page {meta.page} of {last}</span>
    <div className="a-actions">
      <button type="button" className="a-button" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>Previous</button>
      <button type="button" className="a-button" disabled={meta.page >= last} onClick={() => onPage(meta.page + 1)}>Next</button>
    </div>
  </div>
}

export function Confirm({ title, summary, label, onCancel, onConfirm, children, danger, disabled }) {
  const ref = useRef(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    const previouslyFocused = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      if (previouslyFocused?.isConnected) previouslyFocused.focus()
    }
  }, [])
  return <dialog className="a-dialog" ref={ref} aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); onCancel() }}>
    <h2 id={titleId}>{title}</h2>
    {summary && <p>{summary}</p>}
    {children}
    <div className="a-actions">
      <button type="button" className="a-button" onClick={onCancel}>Cancel</button>
      <button type="button" className={`a-button ${danger ? 'a-danger' : 'a-primary'}`} onClick={onConfirm} disabled={disabled}>{label}</button>
    </div>
  </dialog>
}

export function RecordMeta({ record }) {
  return <div className="a-record-meta">
    <Badge value={record.isDeleted ? 'archived' : record.status} />
    {record.reviewStatus && <Badge value={record.reviewStatus} />}
    {record.verificationStatus && <Badge value={record.verificationStatus} />}
    {record.hidden && <Badge value="hidden" />}
    <span>Version {record.version} · Updated {formatDate(record.updatedAt)}</span>
  </div>
}
