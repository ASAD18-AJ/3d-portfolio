import React, { useEffect, useState } from 'react'
import { withQuery } from './api.js'
import { resources } from './content.js'
import { ErrorBox, Heading, Icon, Loading } from './ui.jsx'

const reviewKinds = ['projects', 'experiences', 'skills', 'testimonials']
const metrics = [
  ['projects', 'Total projects', 'projects', 'projects'],
  ['published', 'Published projects', 'check', 'projects'],
  ['drafts', 'Draft projects', 'drafts', 'projects'],
  ['review', 'Pending review', 'review', null],
  ['experiences', 'Experiences', 'experiences', 'experiences'],
  ['skills', 'Skills', 'skills', 'skills'],
  ['messages', 'Contact messages', 'inbox', 'messages'],
  ['unread', 'Unread inquiries', 'testimonials', 'messages'],
]

async function loadOverview(api, signal) {
  const count = async (kind, filters = {}) => (await api.get(withQuery(`/${kind}`, { limit: 1, ...filters }), signal)).meta.total
  const keys = ['projects', 'published', 'drafts', 'experiences', 'skills', 'messages', 'unread']
  const [counts, pending, settings] = await Promise.all([
    Promise.all([count('projects'), count('projects', { status: 'published' }), count('projects', { status: 'draft' }),
      count('experiences'), count('skills'), count('messages'), count('messages', { status: 'new' })]),
    Promise.all(reviewKinds.map((kind) => count(kind, { reviewStatus: 'pending' }))),
    api.get('/site-settings', signal).then(({ data }) => Number(data.reviewStatus === 'pending')).catch((error) => {
      if (error.code === 'NOT_FOUND') return 0
      throw error
    }),
  ])
  const review = [...pending, settings]
  return { ...Object.fromEntries(keys.map((key, index) => [key, counts[index]])), review: review.reduce((sum, value) => sum + value, 0), breakdown: review }
}

export default function Overview({ api, link }) {
  const Link = link
  const [state, setState] = useState({})
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    loadOverview(api, controller.signal).then(
      (data) => { if (!controller.signal.aborted) setState({ data }) },
      (error) => { if (!controller.signal.aborted) setState({ error }) },
    )
    return () => controller.abort()
  }, [api, attempt])

  const refresh = () => { setState({}); setAttempt((value) => value + 1) }
  const { data, error } = state
  return <>
    <Heading title="Overview" action={<button type="button" className="a-button" disabled={!data && !error} onClick={refresh}>Refresh</button>}>
      See what’s published, what needs review and what’s waiting in your inbox.
    </Heading>
    {error ? <ErrorBox error={error} retry={refresh} /> : !data ? <Loading label="Loading overview" cards /> : <>
      <div className="a-cards">{metrics.map(([key, label, icon, route]) => {
        const card = <><span className={`a-icon a-icon-${key}`}><Icon name={icon} /></span><strong>{data[key].toLocaleString()}</strong><span>{label}</span></>
        return route ? <Link className="a-stat a-surface" href={`/admin/${route}`} key={key}>{card}</Link> :
          <div className="a-stat a-surface" key={key}>{card}</div>
      })}</div>
      <div className="a-overview-grid">
        <article className="a-surface a-summary">
          <div className="a-summary-title"><span className="a-icon"><Icon name="review" /></span><div><h2>Review queue</h2><p>Active records with pending review</p></div></div>
          <ul>{[...reviewKinds, 'site-settings'].map((kind, index) => <li key={kind}>
            <Link href={`/admin/${kind}`}>{resources[kind].label}</Link><strong>{data.breakdown[index]}</strong>
          </li>)}</ul>
        </article>
        <article className="a-surface a-summary">
          <div className="a-summary-title"><span className="a-icon"><Icon name="inbox" /></span><div><h2>Contact inbox</h2><p>Messages received through the CMS</p></div></div>
          <div className="a-inbox-count"><strong>{data.unread.toLocaleString()}</strong><span>unread {data.unread === 1 ? 'inquiry' : 'inquiries'}</span></div>
          <Link className="a-button" href="/admin/messages">Open inbox</Link>
        </article>
      </div>
    </>}
  </>
}
