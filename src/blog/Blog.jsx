import React, { useEffect } from 'react'
import Markdown from './Markdown'
import { ContentState, SafeImage } from '../components/PublicContent'
import { localAsset } from '../public-api/content'
import { client, usePublicRequest } from '../public-api/usePortfolio'
import './blog.css'

const tagPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const path = window.location.pathname.replace(/\/+$/, '')
const articleSlug = path.startsWith('/blog/') ? path.slice(6) : ''
const params = new URLSearchParams(window.location.search)
const page = /^[1-9]\d{0,2}$|^1000$/.test(params.get('page') ?? '') ? Number(params.get('page')) : 1
const inputTag = params.get('tag') ?? ''
const tag = inputTag.length <= 40 && tagPattern.test(inputTag) ? inputTag : ''
const linkToPage = (current, filter = tag) => `/blog?${new URLSearchParams({ page: current, ...(filter && { tag: filter }) })}`

function validPost(post) {
  return post && typeof post.id === 'string' && typeof post.title === 'string' &&
    typeof post.slug === 'string' && tagPattern.test(post.slug) && post.slug.length <= 120 &&
    typeof post.excerpt === 'string' && Array.isArray(post.tags)
}

async function load(signal) {
  if (articleSlug) {
    const post = await client().article(articleSlug, signal)
    if (!validPost(post) || post.slug !== articleSlug || typeof post.body !== 'string') throw new Error('Invalid article.')
    return post
  }
  const feed = await client().blog(page, tag, signal)
  if (!feed.data.every(validPost)) throw new Error('Invalid article list.')
  return feed
}

function useMetadata(post) {
  useEffect(() => {
    const previousTitle = document.title
    const description = document.createElement('meta')
    description.name = 'description'
    description.content = post?.seoDescription || post?.excerpt || 'Technical writing by Asad Jahangir.'
    document.head.append(description)
    if (post) document.title = `${post.seoTitle || post.title} · Asad Jahangir`
    const canonical = document.createElement('link')
    try {
      const origin = import.meta.env.VITE_PUBLIC_SITE_ORIGIN
      const url = new URL(origin)
      if (url.protocol === 'https:' && url.origin === origin && (post || (!articleSlug && page === 1 && !tag))) {
        canonical.rel = 'canonical'
        canonical.href = `${url.origin}/blog${post ? `/${post.slug}` : ''}`
        document.head.append(canonical)
      }
    } catch { /* Canonicals are optional for local previews. */ }
    return () => { document.title = previousTitle; description.remove(); canonical.remove() }
  }, [post])
}

function Tags({ tags }) {
  return <ul className="blog-tags" aria-label="Article tags">
    {tags.filter((item) => typeof item === 'string' && tagPattern.test(item)).map((item, index) =>
      <li key={`${item}-${index}`}><a href={linkToPage(1, item)}>{item}</a></li>)}
  </ul>
}

function Published({ date }) {
  if (!date || !Number.isFinite(Date.parse(date))) return null
  return <time dateTime={date}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date))}</time>
}

function Article({ post }) {
  return <article className="blog-article">
    <p className="blog-meta"><Published date={post.publishedAt} /></p>
    <h1>{post.title}</h1>
    <p className="blog-excerpt">{post.excerpt}</p>
    <Tags tags={post.tags} />
    {post.coverPath && <SafeImage src={localAsset(post.coverPath)} alt="" className="blog-cover" />}
    <Markdown body={post.body} />
  </article>
}

function Feed({ result }) {
  const { data, meta } = result
  return <>
    {tag && <p className="blog-meta">Tagged {tag} · <a href="/blog">Clear filter</a></p>}
    {!data.length && <p className="public-state">No published articles on this page.</p>}
    <div className="blog-grid">{data.map((post) => <article className="blog-card" key={post.id}>
      {post.coverPath && <SafeImage src={localAsset(post.coverPath)} alt="" className="blog-cover" />}
      <div>
        <p className="blog-meta"><Published date={post.publishedAt} /></p>
        <h2><a href={`/blog/${post.slug}`}>{post.title}</a></h2>
        <p>{post.excerpt}</p>
        <Tags tags={post.tags} />
      </div>
    </article>)}</div>
    {(meta.totalPages > 1 || page > 1) && <nav className="blog-pages" aria-label="Article pages">
      {page > 1 && <a href={linkToPage(page - 1)}>Previous page</a>}
      <span>Page {page} of {Math.max(1, meta.totalPages)}</span>
      {page < Math.min(1000, meta.totalPages) && <a href={linkToPage(page + 1)}>Next page</a>}
    </nav>}
  </>
}

export default function Blog() {
  const resource = usePublicRequest(load)
  const post = articleSlug && resource.data
  useMetadata(post)
  return <div className="blog-shell">
    <header className="blog-top"><a href="/" aria-label="Portfolio home">Asad | AJ</a><a href="/blog">Technical blog</a></header>
    <main>
      {!articleSlug && <h1>Technical blog</h1>}
      {resource.error?.status === 404 ? <><h1>Article unavailable</h1><p>This article could not be found.</p><a href="/blog">Browse published articles</a></> :
        <ContentState resource={resource} label={articleSlug ? 'article' : 'articles'} />}
      {resource.data && (articleSlug ? <Article post={post} /> : <Feed result={resource.data} />)}
    </main>
  </div>
}

