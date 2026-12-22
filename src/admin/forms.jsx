import React, { useId, useState } from 'react'
import { changeField, contentPayload, formValues, humanize, initialValue, visibleFields } from './content.js'
import { ErrorBox } from './ui.jsx'
import Markdown from '../blog/Markdown'

function InputField({ descriptor, value, onChange, errors, path }) {
  const id = useId()
  const { type, label, optional, hint } = descriptor
  const error = errors[path]
  const info = <>{hint && <small id={`${id}-hint`}>{hint}</small>}{error && <small className="a-field-error" id={`${id}-error`}>{error}</small>}</>
  const common = { id, 'aria-invalid': !!error, 'aria-describedby': [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined }

  if (type === 'group') return <fieldset className="a-fieldset">
    <legend>{label}</legend>
    {value == null ? <button className="a-button" type="button" onClick={() => onChange(initialValue({ ...descriptor, optional: false }))}>Add {label.toLowerCase()}</button> :
      <div className="a-form-grid">{descriptor.fields.map((child) => <InputField key={child.key} descriptor={child}
        value={value[child.key]} onChange={(next) => onChange({ ...value, [child.key]: next })} errors={errors} path={`${path}.${child.key}`} />)}</div>}
    {info}
  </fieldset>

  if (type === 'list') {
    const items = value ?? []
    return <fieldset className="a-fieldset">
      <legend>{label} <span className="a-count">{items.length}</span></legend>
      {items.map((item, index) => <div className="a-repeat" key={index}>
        <InputField descriptor={descriptor.item} value={item} errors={errors} path={`${path}.${index}`}
          onChange={(next) => onChange(items.map((entry, position) => position === index ? next : entry))} />
        <button type="button" className="a-button" onClick={() => onChange(items.filter((_, position) => position !== index))}
          aria-label={`Remove ${descriptor.item.label.toLowerCase()} ${index + 1}`}>Remove</button>
      </div>)}
      <button type="button" className="a-button" disabled={items.length >= descriptor.max}
        onClick={() => onChange([...items, initialValue(descriptor.item)])}>Add {descriptor.item.label.toLowerCase()}</button>
      {info}
    </fieldset>
  }

  if (type === 'rotation') return <fieldset className="a-fieldset">
    <legend>{label}</legend>
    {value == null ? <button type="button" className="a-button" onClick={() => onChange([0, 0, 0])}>Set rotation</button> :
      <div className="a-axis">{['X', 'Y', 'Z'].map((axis, index) =>
        <label key={axis}>{axis}<input type="number" step="any" value={value[index]} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => onChange(value.map((item, position) => position === index ? event.target.value : item))} /></label>)}
        <button type="button" className="a-button" onClick={() => onChange(undefined)}>Clear rotation</button>
      </div>}
    {info}
  </fieldset>

  return <div className={`a-field ${type === 'textarea' ? 'a-wide' : ''}`}>
    <label htmlFor={id}>{label}</label>
    {type === 'boolean' ? <input {...common} type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} /> :
      type === 'select' ? <select {...common} value={value ?? ''} onChange={(event) => onChange(event.target.value || undefined)}>
        {optional && <option value="">None</option>}
        {descriptor.choices.map((choice) => <option key={choice} value={choice}>{humanize(choice)}</option>)}
      </select> :
        type === 'textarea' ? <textarea {...common} rows={descriptor.rows ?? 4} maxLength={descriptor.max} value={value ?? ''}
          onChange={(event) => onChange(event.target.value)} /> :
          <input {...common} type={type === 'number' ? 'number' : 'text'} value={value ?? ''}
            step={descriptor.integer ? 1 : 'any'} maxLength={descriptor.max} onChange={(event) => onChange(event.target.value)} />}
    {info}
  </div>
}

export function ContentForm({ kind, record, busy, blocked, onSave, onCancel }) {
  const [values, setValues] = useState(() => formValues(kind, record))
  const [errors, setErrors] = useState({})
  const [notice, setNotice] = useState('')

  function submit(event) {
    event.preventDefault()
    const result = contentPayload(kind, values, record)
    setErrors(result.errors)
    const keys = Object.keys(result.errors)
    if (keys.length) {
      setNotice(`Review ${keys.length} highlighted ${keys.length === 1 ? 'field' : 'fields'}.`)
    } else if (!Object.keys(result.data).length) {
      setNotice('There are no changes to save.')
    } else {
      setNotice('')
      onSave(result.data)
    }
  }
  return <form className="a-form" onSubmit={submit} noValidate>
    {kind === 'skills' && <p className="a-muted">Changing the type clears fields that belong to the previous type when you save.</p>}
    <fieldset disabled={busy} className="a-form-grid a-form-fields">
      {visibleFields(kind, values).map((descriptor) => <InputField key={descriptor.key} descriptor={descriptor} value={values[descriptor.key]}
        onChange={(value) => {
          setValues((existing) => changeField(kind, existing, descriptor.key, value))
          setErrors((existing) => Object.fromEntries(Object.entries(existing).filter(([key]) => key.split('.')[0] !== descriptor.key)))
        }} path={descriptor.key} errors={errors} />)}
    </fieldset>
    {kind === 'blog-posts' && <details className="a-fieldset">
      <summary>Markdown preview</summary>
      {values.body ? <Markdown body={values.body} /> : <p className="a-muted">Enter Markdown to preview the article.</p>}
    </details>}
    {notice && <ErrorBox error={{ message: notice }} />}
    <div className="a-actions a-form-footer">
      <button type="button" className="a-button" disabled={busy} onClick={onCancel}>Cancel</button>
      <button className="a-button a-primary" disabled={busy || blocked}>{record ? 'Save changes' : 'Create draft'}</button>
    </div>
  </form>
}

export function FieldsView({ fields, record }) {
  return <dl className="a-detail-grid">{fields.filter(({ key }) => record[key] != null).map((descriptor) =>
    <div key={descriptor.key} className={['textarea', 'list', 'group'].includes(descriptor.type) ? 'a-wide' : ''}>
      <dt>{descriptor.label}</dt>
      <dd><FieldValue descriptor={descriptor} value={record[descriptor.key]} /></dd>
    </div>)}</dl>
}

function FieldValue({ descriptor, value }) {
  if (descriptor.type === 'group') return <FieldsView fields={descriptor.fields} record={value} />
  if (descriptor.type === 'list') return value.length ? <ul>{value.map((item, index) =>
    <li key={index}><FieldValue descriptor={descriptor.item} value={item} /></li>)}</ul> : 'None'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (Array.isArray(value)) return value.join(', ')
  return String(value) || '—'
}
