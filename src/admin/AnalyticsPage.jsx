import React, { useState } from 'react'
import { withQuery } from './api.js'
import { useResource } from './hooks.js'
import { ErrorBox, Heading, Loading, Table } from './ui.jsx'

const labels = [
  ['home_view', 'Home loads'],
  ['project_link_click', 'Published project link clicks'],
  ['resume_request', 'Résumé file requests'],
  ['contact_inquiry', 'Retained contact inquiries'],
]
const utc = (value) => new Date(value).toISOString().slice(0, 10)
const day = 86400000

export default function AnalyticsPage({ api }) {
  const [bounds] = useState(() => {
    const now = Date.now()
    return { min: utc(now - 89 * day), max: utc(now), initial: utc(now - 29 * day) }
  })
  const [from, setFrom] = useState(bounds.initial)
  const [to, setTo] = useState(bounds.max)
  const [range, setRange] = useState({ from: bounds.initial, to: bounds.max })
  const [validation, setValidation] = useState(null)
  const resource = useResource(api, withQuery('/analytics', range))
  const report = resource.result?.data
  const columns = [{ label: 'Date (UTC)', cell: (row) => row.day },
    ...labels.map(([key, label]) => ({ label, cell: (row) => row[key].toLocaleString() }))]

  return <>
    <Heading title="Analytics">Daily totals for public activity and stored contact inquiries.</Heading>
    <form className="a-surface a-filters" onSubmit={(event) => {
      event.preventDefault()
      if (from > to) return setValidation({ message: 'The start date must be on or before the end date.' })
      setValidation(null)
      setRange({ from, to })
    }}>
      <label className="a-field">From (UTC)<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} min={bounds.min} max={bounds.max} required /></label>
      <label className="a-field">To (UTC)<input type="date" value={to} onChange={(event) => setTo(event.target.value)} min={bounds.min} max={bounds.max} required /></label>
      <button className="a-button a-primary">Apply dates</button>
    </form>
    <ErrorBox error={validation ?? resource.error} retry={resource.error && !validation ? resource.retry : undefined} />
    {resource.loading && <Loading label="Loading analytics" />}
    {report && <>
      <div className="a-cards a-phase6-block">{labels.map(([key, label]) => <div key={key} className="a-surface a-stat">
        <strong>{report.totals[key].toLocaleString()}</strong><span>{label}</span>
      </div>)}</div>
      <div className="a-surface a-editor a-phase6-block">
        <h2>Daily totals</h2>
        {labels.every(([key]) => report.totals[key] === 0) && <p>No recorded activity in this date range.</p>}
        <p className="a-muted">Events can include repeat activity and automated traffic. Inquiry counts include only retained records.</p>
        <Table label="Daily analytics" columns={columns} rows={report.days} rowKey={(row) => row.day} />
      </div>
    </>}
  </>
}
