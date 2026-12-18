import React, { useState } from 'react'
import { useMutation, useResource } from './hooks.js'
import { Conflict } from './mutations.jsx'
import { Badge, Confirm, ErrorBox, Heading, Loading } from './ui.jsx'

export default function ResumePage({ api, toast }) {
  const resource = useResource(api, '/resume')
  if (resource.loading) return <Loading label="Loading résumé settings" />
  if (resource.error) return <ErrorBox error={resource.error} retry={resource.retry} />
  return <ResumeEditor api={api} toast={toast} initial={resource.result.data} />
}

function ResumeEditor({ api, toast, initial }) {
  const [saved, setSaved] = useState(initial)
  const [draft, setDraft] = useState(initial)
  const [confirming, setConfirming] = useState(false)
  const mutation = useMutation({ api, path: '/resume', onSuccess(resume) {
    setSaved(resume)
    setDraft(resume)
    toast('Résumé settings saved')
  } })
  const field = (name) => (event) => setDraft({ ...draft, [name]: event.target.value })

  return <>
    <Heading title="Résumé">Manage the PDF made available from the public portfolio.</Heading>
    <div className="a-record-meta">
      <Badge value={saved.available ? 'published' : saved.visible ? 'missing' : 'hidden'} />
      <span>{saved.version === null ? `Using ${saved.source === 'bundled' ? 'the bundled default' : 'published site settings'}` : `Version ${saved.version}`}</span>
    </div>
    <ErrorBox error={mutation.error} />
    <Conflict conflict={mutation.conflict}
      renderLatest={(latest) => <p>{latest.title} · {latest.assetPath} · {latest.visible ? 'Visible' : 'Hidden'}</p>}
      onUseLatest={(latest) => { setSaved(latest); setDraft(latest); mutation.reset() }}
      onBack={() => window.location.reload()} />
    <form className="a-surface a-editor a-form" onSubmit={(event) => { event.preventDefault(); setConfirming(true) }}>
      <fieldset className="a-form-grid a-form-fields" disabled={mutation.busy}>
        <label className="a-field">Document title<input required maxLength={150} value={draft.title} onChange={field('title')} /></label>
        <label className="a-field">Bundled PDF path<input required maxLength={150} placeholder="/resume.pdf" value={draft.assetPath} onChange={field('assetPath')} /></label>
        <label className="a-field">Revision date<input type="date" value={draft.revisionDate ?? ''} onChange={field('revisionDate')} /></label>
        <label className="a-checkbox"><input type="checkbox" checked={draft.visible}
          onChange={(event) => setDraft({ ...draft, visible: event.target.checked })} /> Show in the public portfolio</label>
      </fieldset>
      <p className="a-muted">Choose a PDF already bundled at the root of the public assets directory.</p>
      <div className="a-actions a-form-footer">
        <button type="submit" className="a-button a-primary" disabled={mutation.busy || !!mutation.conflict}>Save changes</button>
      </div>
    </form>
    {confirming && <Confirm title="Save résumé settings?" summary="This changes the public résumé selection immediately."
      label="Confirm save" onCancel={() => setConfirming(false)} onConfirm={() => {
        setConfirming(false)
        mutation.run('PATCH', { version: saved.version, data: {
          title: draft.title.trim(), assetPath: draft.assetPath.trim(), visible: draft.visible, revisionDate: draft.revisionDate || null,
        } })
      }} />}
  </>
}
