import React, { useState } from 'react'
import { withQuery } from './api.js'
import { formatDate, humanize } from './content.js'
import { useMutation, useResource } from './hooks.js'
import { Conflict } from './mutations.jsx'
import { Badge, Confirm, Empty, ErrorBox, Filter, Heading, Loading, Pagination, RecordMeta, Table } from './ui.jsx'

const statuses = ['new', 'read', 'replied', 'archived']
const notifications = ['pending', 'sending', 'sent', 'failed', 'disabled']

export function InboxList({ api, link }) {
  const Link = link
  const [filters, setFilters] = useState({ page: 1, limit: 20, status: '', notificationStatus: '' })
  const data = useResource(api, withQuery('/messages', filters))
  const columns = [
    { label: 'Inquiry', cell: (row) => <div className="a-cell-record"><Link href={`/admin/messages/${row.id}`}>{row.subject || 'No subject'}</Link><small>{row.name}</small></div> },
    { label: 'Status', cell: (row) => <Badge value={row.status} /> },
    { label: 'Notification', cell: (row) => <Badge value={row.notificationStatus} /> },
    { label: 'Received', cell: (row) => formatDate(row.createdAt) },
  ]
  return <>
    <Heading title="Inbox">Read contact inquiries and manage owner notifications.</Heading>
    <div className="a-surface">
      <div className="a-filters">
        <Filter label="Status" values={[[ '', 'All statuses'], ...statuses]} value={filters.status} onChange={(status) => setFilters({ ...filters, status, page: 1 })} />
        <Filter label="Notification" values={[[ '', 'All notifications'], ...notifications]} value={filters.notificationStatus} onChange={(notificationStatus) => setFilters({ ...filters, notificationStatus, page: 1 })} />
      </div>
      {data.loading && <Loading label="Loading inquiries" />}
      <ErrorBox error={data.error} retry={data.retry} />
      {data.result && <>
        {data.result.data.length ? <Table label="Contact inquiries" rows={data.result.data} columns={columns} /> :
          <Empty title="No inquiries found">Contact inquiries appear here when submitted through the CMS contact API.</Empty>}
        <Pagination meta={data.result.meta} onPage={(page) => setFilters({ ...filters, page })} />
      </>}
    </div>
  </>
}

export function InboxDetail(props) {
  const path = `/messages/${props.id}`
  const data = useResource(props.api, path)
  if (data.loading) return <Loading label="Loading inquiry" />
  if (data.error) return <ErrorBox error={data.error} retry={data.retry} />
  return <InboxRecord {...props} path={path} initial={data.result.data} />
}

function InboxRecord({ api, path, initial, link, navigate, toast }) {
  const Link = link
  const [record, setRecord] = useState(initial)
  const [status, setStatus] = useState(initial.status)
  const [note, setNote] = useState(initial.internalNote ?? '')
  const [dialog, setDialog] = useState(null)
  const mutation = useMutation({
    api, path,
    onSuccess(data, suffix) {
      setRecord(data)
      if (!suffix) {
        setStatus(data.status)
        setNote(data.internalNote ?? '')
      }
      toast(suffix ? `Notification status: ${humanize(data.notificationStatus)}` : 'Inquiry updated')
    },
  })
  const blocked = mutation.busy || !!mutation.conflict
  const canRetry = record.notificationStatus !== 'sent' && record.notificationAttempts < 5
  const dirty = status !== record.status || note !== (record.internalNote ?? '')
  const patch = {
    version: record.version,
    ...(status !== record.status && { status }),
    ...(note !== (record.internalNote ?? '') && { internalNote: note }),
  }
  return <>
    <Link href="/admin/messages" className="a-back">All inquiries</Link>
    <Heading title={record.subject || 'No subject'}>{record.name} · {record.email}</Heading>
    <RecordMeta record={record} />
    <ErrorBox error={mutation.error} />
    <Conflict conflict={mutation.conflict} onBack={() => navigate('/admin/messages')}
      onUseLatest={(latest) => { setRecord(latest); setStatus(latest.status); setNote(latest.internalNote ?? ''); mutation.reset() }}
      renderLatest={(latest) => <dl className="a-detail-grid">
        <div><dt>Status</dt><dd>{humanize(latest.status)}</dd></div>
        <div><dt>Internal note</dt><dd>{latest.internalNote || '—'}</dd></div>
      </dl>} />
    <div className="a-inquiry-grid">
      <article className="a-surface a-editor">
        <h2>Message</h2>
        <p className="a-muted">Received {formatDate(record.createdAt)} · Retained until {formatDate(record.expiresAt)}</p>
        <p className="a-message">{record.message}</p>
      </article>
      <aside className="a-surface a-editor">
        <h2>Owner notification</h2>
        <div className="a-record-meta"><Badge value={record.notificationStatus} />{record.notificationAttempts} of 5 attempts</div>
        {record.notifiedAt && <p className="a-muted">Sent {formatDate(record.notifiedAt)}</p>}
        {canRetry && <button type="button" className="a-button" disabled={blocked} onClick={() => setDialog('retry')}>Retry notification</button>}
        {record.notificationStatus === 'disabled' && <p className="a-muted">The API has recorded email delivery as disabled.</p>}
      </aside>
    </div>
    <form className="a-surface a-editor a-form" onSubmit={(event) => { event.preventDefault(); setDialog('save') }}>
      <h2>Manage inquiry</h2>
      <fieldset disabled={mutation.busy} className="a-form-fields">
        <Filter label="Message status" value={status} values={statuses} onChange={setStatus} />
        <label className="a-field">Internal note<textarea rows={4} maxLength={4000} value={note} onChange={(event) => setNote(event.target.value)} /></label>
      </fieldset>
      <div className="a-actions a-form-footer"><button className="a-button a-primary" disabled={blocked || !dirty}>Save inquiry</button></div>
    </form>
    {dialog && <Confirm title={dialog === 'retry' ? 'Retry owner notification?' : 'Save inquiry changes?'}
      summary={dialog === 'retry' ? 'Check the provider history first if delivery may already have occurred. This action may send another owner notification.' : 'Update the inbox status or internal note.'}
      label={dialog === 'retry' ? 'Confirm retry' : 'Confirm save'} onCancel={() => setDialog(null)} onConfirm={() => {
        setDialog(null)
        if (dialog === 'retry') mutation.run('POST', {}, '/retry-notification')
        else mutation.run('PATCH', patch)
      }} />}
  </>
}
