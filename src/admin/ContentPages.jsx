import React, { useState } from 'react'
import { withQuery } from './api.js'
import { formatDate, humanize, resources } from './content.js'
import { ContentForm, FieldsView } from './forms.jsx'
import { useMutation, useResource } from './hooks.js'
import { Conflict } from './mutations.jsx'
import { Badge, Confirm, Empty, ErrorBox, Filter, Heading, Icon, Loading, Pagination, RecordMeta, Table } from './ui.jsx'

const actionLabels = { approve: 'Approve', publish: 'Publish', unpublish: 'Unpublish', verify: 'Verify', archive: 'Archive', reorder: 'Change sort order' }
const actionSummaries = {
  approve: 'Confirm that the content is accurate and the selected review flags have been resolved. Approval leaves the record as a draft.',
  publish: 'Make this approved record eligible for the public content API. The static portfolio still uses its existing content.',
  unpublish: 'Return this record to draft and pending review.',
  verify: 'Confirm that you verified the endorsement and its attribution with the source.',
  archive: 'Remove this record from active lists and public content. The record remains stored.',
  reorder: 'Set the display order. This resets the record to draft and pending review.',
}
const reviewLabels = {
  owner_review: 'Owner review', content_conflict: 'Conflicting content', unverified_endorsement: 'Unverified endorsement',
  counter_claim: 'Counter claim', generic_social_url: 'Generic social URL', placeholder_url: 'Placeholder URL', missing_asset: 'Missing asset',
}

export function ContentList({ api, kind, link }) {
  const Link = link
  const config = resources[kind]
  const [filters, setFilters] = useState({ page: 1, limit: 20, status: '', reviewStatus: '', hidden: '', category: '', sort: 'sortOrder', direction: 'asc', includeArchived: 'false' })
  const data = useResource(api, withQuery(`/${kind}`, filters))
  const change = (key) => (value) => setFilters((previous) => ({ ...previous, [key]: value, page: 1 }))
  const columns = [
    { label: 'Record', cell: (row) => <div className="a-cell-record">
      {row.isDeleted ? <strong>{row[config.title]}</strong> : <Link href={`/admin/${kind}/${row.id}`}>{row[config.title]}</Link>}
      {row[config.secondary] && <small>{row[config.secondary]}</small>}
    </div> },
    { label: 'Status', cell: (row) => <div className="a-actions"><Badge value={row.isDeleted ? 'archived' : row.status} />{row.hidden && <Badge value="hidden" />}</div> },
    { label: 'Review', cell: (row) => <div className="a-actions"><Badge value={row.reviewStatus} />{row.verificationStatus && <Badge value={row.verificationStatus} />}</div> },
    { label: 'Order', cell: (row) => row.sortOrder },
    { label: 'Updated', cell: (row) => formatDate(row.updatedAt) },
  ]
  return <>
    <Heading title={config.label} action={<Link className="a-button a-primary" href={`/admin/${kind}/new`}><Icon name="plus" /> New {config.singular}</Link>}>{config.description}</Heading>
    <div className="a-surface">
      <div className="a-filters">
        <Filter label="Publication" value={filters.status} values={[[ '', 'Any status'], 'draft', 'published']} onChange={change('status')} />
        <Filter label="Review" value={filters.reviewStatus} values={[[ '', 'Any review'], 'pending', 'approved', 'rejected']} onChange={change('reviewStatus')} />
        <Filter label="Visibility" value={filters.hidden} values={[[ '', 'All visibility'], ['false', 'Visible'], ['true', 'Hidden']]} onChange={change('hidden')} />
        {kind === 'projects' && <Filter label="Category" value={filters.category} values={[[ '', 'All categories'], 'professional', 'independent']} onChange={change('category')} />}
        <Filter label="Sort by" value={filters.sort} values={[[ 'sortOrder', 'Display order'], ['createdAt', 'Creation date']]} onChange={change('sort')} />
        <Filter label="Direction" value={filters.direction} values={[[ 'asc', 'Ascending'], ['desc', 'Descending']]} onChange={change('direction')} />
        <label className="a-checkbox"><input type="checkbox" checked={filters.includeArchived === 'true'} onChange={(event) => change('includeArchived')(String(event.target.checked))} /> Include archived</label>
      </div>
      {data.loading && <Loading label={`Loading ${config.label.toLowerCase()}`} />}
      <ErrorBox error={data.error} retry={data.retry} />
      {data.result && <>
        {data.result.data.length ? <Table label={config.label} columns={columns} rows={data.result.data} /> :
          <Empty title={`No ${config.label.toLowerCase()} found`}>Create a draft or adjust the filters.</Empty>}
        <Pagination meta={data.result.meta} onPage={(page) => setFilters({ ...filters, page })} />
      </>}
    </div>
  </>
}

export function ContentPage({ api, kind, id, link, navigate, toast }) {
  const settings = kind === 'site-settings'
  const path = `/${kind}${settings || id === 'new' ? '' : `/${id}`}`
  const props = { api, kind, path, link, navigate, toast }
  if (id === 'new') return <ContentEditor {...props} />
  return <LoadedContent {...props} />
}

function LoadedContent(props) {
  const { api, kind, path } = props
  const data = useResource(api, path)
  if (data.loading) return <Loading label="Loading record" />
  if (kind === 'site-settings' && data.error?.code === 'NOT_FOUND') return <ContentEditor {...props} />
  if (data.error) return <ErrorBox error={data.error} retry={data.retry} />
  return <ContentEditor {...props} initial={data.result.data} />
}

function ContentEditor({ api, kind, path, initial, link, navigate, toast }) {
  const Link = link
  const config = resources[kind]
  const settings = kind === 'site-settings'
  const [record, setRecord] = useState(initial)
  const [editing, setEditing] = useState(!initial)
  const [dialog, setDialog] = useState(null)
  const [flags, setFlags] = useState([])
  const [sortOrder, setSortOrder] = useState('')
  const [formKey, resetForm] = useState(0)
  const back = settings ? '/admin' : `/admin/${kind}`
  const mutation = useMutation({
    api, path,
    onConflict: (error) => settings && !record && error.status === 409,
    onSuccess(data, suffix, method) {
      const action = suffix.slice(1) || (method === 'DELETE' ? 'archive' : 'save')
      const done = { approve: 'Approved', publish: 'Published', unpublish: 'Unpublished', verify: 'Verified', archive: 'Archived', reorder: 'Sort order updated', save: record ? 'Changes saved' : 'Draft created' }
      toast(done[action])
      if (method === 'DELETE') navigate(back)
      else if (method === 'POST' && !suffix) navigate(`/admin/${kind}/${data.id}`, true)
      else { setRecord(data); setEditing(false) }
    },
  })

  const loadLatest = (latest) => {
    setRecord(latest)
    setEditing(false)
    resetForm((key) => key + 1)
    mutation.reset()
  }
  const save = (data) => {
    if (settings && record && data.resumeAsset === null) {
      setDialog({ type: 'resume' })
      return
    }
    setDialog({ type: 'save', data })
  }
  const actions = record ? [
    ...(kind === 'testimonials' && record.verificationStatus !== 'verified' ? ['verify'] : []),
    ...(record.reviewStatus !== 'approved' && !record.contentNote && record.projectLink !== '#' &&
      (kind !== 'testimonials' || record.verificationStatus === 'verified') ? ['approve'] : []),
    ...(record.status === 'published' ? ['unpublish'] :
      record.reviewStatus === 'approved' && !record.hidden && !record.reviewFlags?.length &&
      (kind !== 'testimonials' || record.verificationStatus === 'verified') ? ['publish'] : []),
    ...(!settings ? ['reorder', 'archive'] : []),
  ] : []

  function confirmAction() {
    const action = dialog.type
    setDialog(null)
    if (action === 'cancel') {
      if (!record) navigate(back)
      else setEditing(false)
      return
    }
    if (action === 'save') {
      if (record || settings) mutation.run('PATCH', { version: record?.version ?? null, data: dialog.data })
      else mutation.run('POST', dialog.data)
      return
    }
    const body = { version: record.version }
    if (action === 'approve') body.resolvedFlags = flags
    if (action === 'reorder') body.sortOrder = Number(sortOrder)
    if (action === 'archive') mutation.run('DELETE', body)
    else mutation.run('POST', body, `/${action}`)
  }

  return <>
    <Link href={back} className="a-back">{settings ? 'Overview' : `All ${config.label.toLowerCase()}`}</Link>
    <Heading title={record?.[config.title] ?? (settings ? config.label : `New ${config.singular}`)}
      action={record && !editing && <button className="a-button a-primary" disabled={mutation.busy || !!mutation.conflict} onClick={() => setEditing(true)}>Edit {config.singular}</button>}>
      {config.description}
    </Heading>
    {record && <RecordMeta record={record} />}
    <ErrorBox error={mutation.error} />
    <Conflict conflict={mutation.conflict} onUseLatest={loadLatest} onBack={() => settings ? window.location.reload() : navigate(back)}
      renderLatest={(latest) => <><RecordMeta record={latest} /><FieldsView fields={config.fields} record={latest} /></>} />
    {record?.reviewFlags?.length > 0 && <div className="a-alert a-review"><Icon name="review" /><div><strong>Review flags</strong>
      <p>{record.reviewFlags.map((flag) => reviewLabels[flag] ?? humanize(flag)).join(' · ')}</p>
      {(record.contentNote || record.projectLink === '#') && <p>Resolve the content note or placeholder project URL before approval.</p>}
    </div></div>}
    {editing ? <div className="a-surface a-editor"><ContentForm key={formKey} kind={kind} record={record} busy={mutation.busy}
      blocked={!!mutation.conflict} onSave={save} onCancel={() => setDialog({ type: 'cancel' })} /></div> :
      <div className="a-surface a-editor">
        <h2>Record details</h2>
        <FieldsView fields={config.fields} record={record} />
        <div className="a-actions a-form-footer">
          {actions.map((action) => <button type="button" key={action}
            className={`a-button ${action === 'archive' ? 'a-danger' : ''}`} disabled={mutation.busy || !!mutation.conflict}
            onClick={() => { setFlags([]); setSortOrder(String(record.sortOrder)); setDialog({ type: action }) }}>{actionLabels[action]}</button>)}
        </div>
      </div>}
    {dialog?.type === 'resume' ? <Confirm title="A résumé path is required once set"
      summary="The settings API accepts a replacement PDF path. It does not support clearing this field."
      label="Return to form" onCancel={() => setDialog(null)} onConfirm={() => setDialog(null)} /> : dialog && <Confirm
      title={dialog.type === 'save' ? (record ? 'Save changes?' : 'Create draft?') : dialog.type === 'cancel' ? 'Discard unsaved changes?' : `${actionLabels[dialog.type]} this record?`}
      label={dialog.type === 'save' ? 'Confirm save' : dialog.type === 'cancel' ? 'Discard changes' : actionLabels[dialog.type]}
      summary={dialog.type === 'save' && record ? 'Saving content changes returns the record to draft and pending review.' :
        kind === 'blog-posts' && dialog.type === 'publish' ? 'Make this article available on the public blog.' : actionSummaries[dialog.type]}
      danger={dialog.type === 'archive'} onCancel={() => setDialog(null)} onConfirm={confirmAction}
      disabled={(dialog.type === 'approve' && flags.length !== record.reviewFlags.length) ||
        (dialog.type === 'reorder' && (!/^\d+$/.test(sortOrder) || Number(sortOrder) > 100000))}>
      {dialog.type === 'approve' && record.reviewFlags.length > 0 && <div className="a-checklist">{record.reviewFlags.map((flag) =>
        <label key={flag} className="a-checkbox"><input type="checkbox" checked={flags.includes(flag)}
          onChange={(event) => setFlags((previous) => event.target.checked ? [...previous, flag] : previous.filter((item) => item !== flag))} /> Resolved {reviewLabels[flag] ?? humanize(flag)}</label>)}</div>}
      {dialog.type === 'reorder' && <label className="a-field">Sort order<input type="number" min={0} max={100000} step={1} value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} /></label>}
    </Confirm>}
  </>
}
