import React from 'react'
import { ErrorBox } from './ui.jsx'

export function Conflict({ conflict, renderLatest, onUseLatest, onBack }) {
  if (!conflict) return null
  return <div className="a-alert a-conflict" role="alert">
    <div>
      <strong>Newer version detected</strong>
      <p>Saving is paused. Review the current server record alongside your unsaved edits.</p>
      <ErrorBox error={conflict.error} />
      {conflict.data && <>
        <details open><summary>Current server record · Version {conflict.data.version}</summary>{renderLatest(conflict.data)}</details>
        <button type="button" className="a-button" onClick={() => onUseLatest(conflict.data)}>Discard edits and load server version</button>
      </>}
      {!conflict.data && <button type="button" className="a-button" onClick={onBack}>Discard edits and return</button>}
    </div>
  </div>
}
