import React, { useCallback, useEffect, useState } from 'react'
import { apiBase, createAdminApi } from './api.js'
import { resources } from './content.js'
import { ContentList, ContentPage } from './ContentPages.jsx'
import { InboxDetail, InboxList } from './Inbox.jsx'
import Overview from './Overview.jsx'
import AnalyticsPage from './AnalyticsPage.jsx'
import ResumePage from './ResumePage.jsx'
import { Confirm, Empty, ErrorBox, Icon, Loading } from './ui.jsx'
import './admin.css'

const nav = [
  { path: '/admin', label: 'Overview', icon: 'overview' },
  ...Object.entries(resources).map(([kind, { label, icon }]) => ({ path: `/admin/${kind}`, label, icon })),
  { path: '/admin/messages', label: 'Inbox', icon: 'inbox' },
  { path: '/admin/analytics', label: 'Analytics', icon: 'overview' },
  { path: '/admin/resume', label: 'Résumé', icon: 'drafts' },
]
const pathname = () => window.location.pathname.replace(/\/+$/, '')

function Brand() {
  return <div className="a-brand"><span className="a-logo"><Icon name="brand" size={22} /></span><span>Portfolio CMS</span></div>
}

function Login({ api, onLogin, expired }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    if (new TextEncoder().encode(password).length > 72) {
      setError({ message: 'Enter a password of at most 72 UTF-8 bytes.' })
      return
    }
    setBusy(true)
    setError(null)
    setPassword('')
    try { onLogin(await api.login({ email: email.trim(), password })) }
    catch (failure) { setError(failure) }
    finally { setBusy(false) }
  }

  return <div className="a-login">
    <div className="a-login-top"><Brand /><a href="/" className="a-button">View portfolio <Icon name="external" size={16} /></a></div>
    <div className="a-login-center">
      <div className="a-login-card a-surface">
        <span className="a-icon"><Icon name="lock" size={23} /></span>
        <h1>Admin sign in</h1>
        <p className="a-muted">Sign in with the portfolio owner account.</p>
        {expired && <div className="a-alert a-review" role="status">Your session ended. Sign in to continue.</div>}
        <ErrorBox error={error} />
        <form onSubmit={submit} className="a-form">
          <label className="a-field">Email address<input type="email" name="email" autoComplete="username" value={email} maxLength={254}
            placeholder="owner@example.com" disabled={busy} required onChange={(event) => setEmail(event.target.value)} /></label>
          <label className="a-field">Password<input type="password" name="password" autoComplete="current-password" value={password}
            disabled={busy} required onChange={(event) => setPassword(event.target.value)} /></label>
          <button className="a-button a-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </div>
    </div>
  </div>
}

function Shell({ session, api, signOut }) {
  const [path, setPath] = useState(pathname)
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [toastMessage, setToast] = useState(null)
  const [logoutDialog, setLogoutDialog] = useState(false)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [logoutError, setLogoutError] = useState(null)

  useEffect(() => {
    const onBack = () => { setPath(pathname()); setMobileOpen(false) }
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])
  useEffect(() => {
    if (!toastMessage) return
    const timeout = setTimeout(() => setToast(null), 5500)
    return () => clearTimeout(timeout)
  }, [toastMessage])
  useEffect(() => {
    if (!mobileOpen) return
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMobileOpen(false)
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [mobileOpen])

  const navigate = useCallback((href, replace = false) => {
    window.history[replace ? 'replaceState' : 'pushState'](null, '', href)
    setPath(pathname())
    setMobileOpen(false)
    window.scrollTo(0, 0)
    document.getElementById('admin-main')?.focus({ preventScroll: true })
  }, [])

  const Link = useCallback(({ href, children, ...props }) => <a {...props} href={href} onClick={(event) => {
    if (event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return
    event.preventDefault()
    navigate(href)
  }}>{children}</a>, [navigate])

  async function logout() {
    setLogoutDialog(false)
    setLogoutBusy(true)
    setLogoutError(null)
    try { await api.logout(); signOut() }
    catch (error) { if (error.status !== 401) setLogoutError(error) }
    finally { setLogoutBusy(false) }
  }

  const active = nav.find(({ path: section }) => path === section || (section !== '/admin' && path.startsWith(`${section}/`)))
  const [, , kind, id, extra] = path.split('/')
  const validId = /^[a-f\d]{24}$/i.test(id ?? '')
  const pageProps = { api, kind, id, link: Link, navigate, toast: (message) => setToast({ message }) }
  let page
  if (path === '/admin') page = <Overview {...pageProps} />
  else if (path === '/admin/analytics') page = <AnalyticsPage api={api} />
  else if (path === '/admin/resume') page = <ResumePage {...pageProps} />
  else if (kind === 'messages' && path === active?.path) page = <InboxList {...pageProps} />
  else if (kind === 'messages' && validId && extra === undefined) page = <InboxDetail {...pageProps} />
  else if (kind === 'site-settings' && path === active?.path) page = <ContentPage {...pageProps} />
  else if (Object.hasOwn(resources, kind) && kind !== 'site-settings' && path === active?.path) page = <ContentList {...pageProps} />
  else if (Object.hasOwn(resources, kind) && kind !== 'site-settings' && (validId || id === 'new') && extra === undefined) page = <ContentPage {...pageProps} />
  else page = <Empty title="Page unavailable"><Link href="/admin">Return to overview</Link></Empty>

  return <div className={`a-shell ${collapsed ? 'a-collapsed' : ''} ${mobileOpen ? 'a-mobile-open' : ''}`}>
    <a className="a-skip" href="#admin-main">Skip to content</a>
    <aside className="a-sidebar" id="admin-navigation">
      <div className="a-sidebar-brand"><Brand /></div>
      <nav aria-label="Admin navigation">
        <p className="a-nav-label">Workspace</p>
        {nav.map(({ path: target, icon, label }) => <Link href={target} key={target} title={label} aria-label={label}
          aria-current={active?.path === target ? 'page' : undefined} className="a-nav-link">
          <Icon name={icon} /><span>{label}</span>
        </Link>)}
      </nav>
      <div className="a-side-footer">
        <a className="a-nav-link" href="/" title="View portfolio" aria-label="View portfolio"><Icon name="external" /><span>View portfolio</span></a>
      </div>
    </aside>
    {mobileOpen && <button type="button" className="a-overlay" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <div className="a-workspace">
      <header className="a-topbar">
        <div className="a-topbar-section">
          <button className="a-button a-icon-button a-desktop-toggle" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-controls="admin-navigation" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}><Icon name="panel" /></button>
          <button className="a-button a-icon-button a-mobile-toggle" aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-controls="admin-navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)}><Icon name={mobileOpen ? 'close' : 'menu'} /></button>
          <span className="a-breadcrumb">{active?.label ?? 'Admin'}</span>
        </div>
        <div className="a-topbar-section">
          <span className="a-avatar" aria-hidden="true">{session.email[0].toUpperCase()}</span>
          <span className="a-account"><strong>Owner</strong><small>{session.email}</small></span>
          <button className="a-button a-icon-button" aria-label="Sign out" title="Sign out" disabled={logoutBusy} onClick={() => setLogoutDialog(true)}><Icon name="logout" /></button>
        </div>
      </header>
      <main id="admin-main" tabIndex={-1} className="a-main">
        <ErrorBox error={logoutError} />
        <React.Fragment key={path}>{page}</React.Fragment>
      </main>
    </div>
    {toastMessage && <div className="a-toast" role="status"><Icon name="check" />{toastMessage.message}
      <button className="a-button a-icon-button" aria-label="Dismiss notification" onClick={() => setToast(null)}><Icon name="close" size={16} /></button></div>}
    {logoutDialog && <Confirm title="Sign out of the dashboard?" summary="Any unsaved edits will be lost."
      label="Sign out" onCancel={() => setLogoutDialog(false)} onConfirm={logout} />}
  </div>
}

function AdminSession({ base }) {
  const [session, setSession] = useState({ loading: true })
  const [attempt, tryAgain] = useState(0)
  const [api] = useState(() => createAdminApi({ base, onExpired: () => setSession({ expired: true }) }))

  useEffect(() => {
    const controller = new AbortController()
    api.restore(controller.signal).then(
      (owner) => { if (!controller.signal.aborted) setSession({ owner }) },
      (error) => { if (!controller.signal.aborted) setSession(error.status === 401 ? {} : { error }) },
    )
    return () => controller.abort()
  }, [api, attempt])

  if (session.loading) return <div className="a-start"><Brand /><Loading label="Checking session" /></div>
  if (session.error) return <div className="a-start"><Brand /><ErrorBox error={session.error} retry={() => {
    setSession({ loading: true })
    tryAgain((value) => value + 1)
  }} /><a href="/">View portfolio</a></div>
  if (!session.owner) return <Login api={api} expired={session.expired} onLogin={(owner) => setSession({ owner })} />
  return <Shell api={api} session={session.owner} signOut={() => setSession({})} />
}

export default function AdminApp() {
  useEffect(() => { document.title = 'Portfolio CMS · Admin' }, [])
  let base
  try { base = apiBase(import.meta.env.VITE_ADMIN_API_ORIGIN, window.location.origin, import.meta.env.DEV) }
  catch (error) { return <div className="admin"><div className="a-start"><Brand /><ErrorBox error={error} /><a href="/">View portfolio</a></div></div> }
  return <div className="admin"><AdminSession base={base} /></div>
}
