# 3D Portfolio CMS — Architecture v1.0

**Status:** Approved scope (Option B); architecture baseline, not an implementation report  
**Basis:** Inspected uploaded `3d-portfolio-main.zip` on 2026-11-21  
**Product:** Single-owner, content-managed developer portfolio with public React/Three.js site and private React admin console

## 1. Goals and non-goals

### Goals
- Allow the portfolio owner to manage projects, professional experience, skills, settings, testimonials, blog articles, media, résumé, and inquiries without editing frontend code.
- Preserve the current public portfolio design, GSAP behavior, Three.js models, and accessible reduced-motion support.
- Provide safe publishing: drafts are not visible, only approved content is public, and admin endpoints are authenticated.
- Support a maintainable backend that is easy to explain, test, deploy, and extend.

### Non-goals for v1
- Multi-tenancy, public accounts, e-commerce, payments, queues, microservices, Kubernetes, and AI chatbot.
- Rebuilding the existing site using Next.js or changing the 3D scenes.
- Automatic migration of unverified client claims into public verified content.

## 2. Verified source audit

The ZIP contains a **React 19 + Vite 7** frontend, Tailwind 4, Three.js / React Three Fiber / Drei, GSAP, and EmailJS. There is no application backend, no router dependency, and no test suite in the uploaded source.

| Existing source | Verified content and constraints |
|---|---|
| `src/constants/index.js` | `professionalWork` (3), `allProjects` (4 active data objects, one `hidden`), `expCards` (3), `techStackIcons`, `testimonials`, `socialImgs`, `counterItems`, `logoIconsList`, `abilities`, `words`, `navLinks` |
| `src/sections/ShowcaseSection.jsx` | Destructures exactly three `professionalWork` items and assigns fixed positions: `primary`, `recruitment`, `crm` |
| `src/sections/AllProjects.jsx` | Filters `hidden`, uses `id`, `featured`, `imagePath`, `projectLink`, `tags`, `backgroundColor`, `longDescription`; animations target existing DOM |
| `src/sections/TechStack.jsx` and `src/components/Models/TechLogos/TechIcon.jsx` | Model skills need `type`, `modelPath`, numeric `scale`, numeric `[x,y,z]` `rotation`; image and text skills use other fields |
| `src/sections/Contact.jsx` | EmailJS browser integration with fields `name`, `email`, `message`; success/error state needs improvement when API integration begins |
| `src/sections/Hero.jsx` | Résumé is `/Asad_Jahangir_Resume.pdf` in `public/`; animated hero wording and counters are static |
| `src/sections/Footer.jsx` | Blog link targets `/` rather than a blog page; social URLs are generic platform homepages |
| `src/sections/ProjectDetail.jsx` | Existing component not mounted by current `App.jsx` |
| `src/constants/index.js` review flags | Six testimonial entries appear template-like; XORA title and descriptive details explicitly conflict; two counter claims may need substantiation |

## 3. Technology and design decisions

| Layer | Choice | Rationale |
|---|---|---|
| Public frontend | Keep existing React/Vite/Three.js | Lowest regression risk |
| Admin frontend | Protected, code-split React `/admin/*` routes added in later phase | Avoid loading admin bundle for regular visitors |
| Server | Node.js supported LTS + Express, ES modules | Matches existing JavaScript skills and repository conventions |
| Persistence | MongoDB Atlas / MongoDB local + Mongoose | Flexible document schemas, robust indexes |
| Validation | Zod at server boundary; Mongoose schema validation | Explicit API contracts |
| Authentication | Single-owner server-side session; random opaque cookie, MongoDB-backed session storage | Easy revocation and logout; avoid refresh-token complexity |
| Cookie and CSRF | HttpOnly + Secure production cookie + SameSite=Lax or Strict; CSRF mitigation on unsafe authenticated requests | Defense in depth |
| API | JSON REST at `/api/v1` | Stable clients and testing |
| Images and models | Keep current paths to `public/images` and `public/models` | Avoid large migrations and preserve 3D behavior |
| New media | AWS S3 or equivalent managed object storage in Phase 4 | Private upload credentials server-side |
| Blog | Markdown body, sanitized rendering, draft/publish | Safe authoring without executing MDX JSX |
| Analytics | Aggregated first-party events with limited retention and no IP fingerprinting | Useful without unnecessary personal data |
| Production | Static Vite frontend + reverse-proxied `/api` Express server over HTTPS | Same-origin cookies and simpler CORS |

Do not put secrets in `VITE_*` environment variables. During local development only, configure Vite proxy or explicitly allowlisted CORS origin with credentials as needed. Production traffic should ideally be same-origin.

## 4. Logical data model

Common content fields: `_id`, `status` (`draft` or `published`), `sortOrder`, `createdAt`, `updatedAt`. Only published, non-hidden, approved content is returned from public content APIs. Delete behavior is soft-delete or explicit confirmation as appropriate; default to retaining important records.

### `admins`
- `email` (normalized, unique), `passwordHash` (Argon2id recommended), `role` (single value `owner`), `active`, `lastLoginAt`, timestamps.
- Created by one-time private CLI bootstrap command, **never** by a public registration endpoint. Passwords never appear in logs.

### `sessions`
- Server-side session store (e.g. connect-mongo), TTL expiration, securely generated session IDs.
- User cookie contains only opaque identifier, not account attributes.

### `projects`
- `title`, `slug` (unique), `category` (`professional` or `independent`), `description`, `longDescription`, `tags`, `imagePath`, optional `gallery`, optional `projectLink`, optional `githubLink`, `featured`, `hidden`, `status`, `reviewStatus`, `sortOrder`, timestamps.
- `legacyKey` unique and immutable, e.g. `professional:innovora` / `independent:2`, to support idempotent migration despite numeric versus string source IDs.
- `showcaseSlot` (`primary`, `secondary`, `tertiary`, or null) for professional showcase; validate that the public page receives the three expected positions before switching to the API.
- Preserve optional `mark`, `caption`, `backgroundColor` and `contentNote` during import. Use safe named presentation variants instead of accepting arbitrary CSS from admin data.
- Indexes: unique `slug`; unique `legacyKey` where present; `(category, status, hidden, sortOrder)`.

### `experiences`
- `company`, `title`, `location`, `dateDisplay`, optional `startDate`/`endDate`, `imgPath`, `logoPath`, `responsibilities[]`, optional `review`, `status`, `sortOrder`.
- Source uses human-readable date ranges: preserve them as `dateDisplay`; do not invent exact dates during migration.

### `skills`
- `name`, `type` (`model`, `img`, `text`), `modelPath`, `imgPath`, `mark`, `scale`, `rotation` (exactly 3 numeric values), `displayVariant` (approved enum), `status`, `sortOrder`.
- Restrict paths/types; model assets are **not** stored as binary documents. Existing 3D files remain unchanged. Preserve visual config fidelity.

### `testimonials`
- `name`, `mentions`, `review`, `imgPath`, optional `role`/`company`, `verificationStatus` (`unverified`/`verified`), `status`, `sortOrder`.
- Imported template-looking entries must be saved as **draft/unverified** and flagged for review. Never represent an unverified testimonial as a real client endorsement.

### `site_settings`
- Single versioned document covering: `hero`, `about`, `counterItems`, `navLinks`, `socialImgs`, `abilities`, `logoIconsList`, `techStackImgs`, `resumeAsset`, basic SEO metadata.
- Reuse original shapes where compatible and validate at the boundary. Do not make animation implementation editable as executable code.
- Claims such as client counts and retention must be flagged for manual verification prior to publishing.

### `messages`
- `name`, `email`, `message`, `status` (`unread`, `read`, `replied`, `archived`), `emailDeliveryStatus`, timestamps, optional response notes.
- Rate limit/anti-bot checks; do not unnecessarily retain raw IPs; retention and deletion policy configurable.

### `blog_posts`
- `title`, `slug` unique, `excerpt`, `markdownBody`, `tags[]`, `coverImagePath`, `status`, `publishedAt`, `seoTitle`, `seoDescription`, timestamps.
- Never render arbitrary MDX/HTML without sanitization; SEO strategy must acknowledge current Vite SPA may need pre-render/SSR for robust indexing.

### `media_assets`
- `storageKey`, `publicUrl` or delivery path, `mimeType`, `byteSize`, `fileKind`, `uploadedAt`, `createdBy`.
- Validate size and MIME/signature, generated names, authorized uploads, secure PDF handling. S3 credentials remain backend-only.

### `analytics_events` / aggregates
- Initially use simple coarse events (`page_view`, `project_view`, `resume_download`, `contact_submitted`) and daily aggregates.
- No persistent raw IP, fingerprint, or sensitive analytics. Apply retention and anti-abuse policy.

## 5. API outline (planned, not implemented)

### Public read and submission
- `GET /api/v1/health` — process liveness
- `GET /api/v1/ready` — database readiness
- `GET /api/v1/projects?category=professional|independent` — public approved projects, ordered
- `GET /api/v1/projects/:slug` — public project details
- `GET /api/v1/experiences`
- `GET /api/v1/skills`
- `GET /api/v1/testimonials` — verified, published only
- `GET /api/v1/site-settings`
- `GET /api/v1/blog/posts` and `GET /api/v1/blog/posts/:slug` — published only
- `POST /api/v1/contact` — validated, spam-protected contact inquiry
- `POST /api/v1/analytics/events` — privacy-preserving event (later)

### Protected owner endpoints
- `POST /api/v1/admin/auth/login`, `POST /api/v1/admin/auth/logout`, `GET /api/v1/admin/auth/me`
- `GET|POST /api/v1/admin/projects`, `GET|PATCH|DELETE /api/v1/admin/projects/:id`
- Similar CRUD for experiences, skills, testimonials, blog posts, media, site settings as appropriate
- `GET /api/v1/admin/messages`, `PATCH /api/v1/admin/messages/:id`
- `GET /api/v1/admin/dashboard`, `GET /api/v1/admin/analytics`
- No public registration endpoint, no anonymous writes except restricted contact/analytics endpoints.

### Response conventions
Success: `{ "success": true, "data": ..., "meta"?: ... }`  
Error: `{ "success": false, "error": { "code": "...", "message": "...", "details"?: ... }, "requestId": "..." }`

Error messages safe for clients. Logs may have stack traces but must not leak credentials. Apply pagination, filtering allowlists, stable ordering, and input caps.

## 6. Folder architecture

```text
3d-portfolio-main/
├── src/                         # Existing frontend unchanged until integration
├── public/                      # Existing 3D/image assets unchanged
├── server/
│   ├── src/
│   │   ├── app.js              # Express app creation / middleware / routes
│   │   ├── server.js           # Database connect / listen / shutdown
│   │   ├── config/             # env, db, logger
│   │   ├── middleware/         # errors, 404, request-id, security
│   │   ├── modules/            # auth, projects, experiences, skills, etc.
│   │   ├── routes/             # API v1 router
│   │   └── utils/
│   ├── scripts/                # owner bootstrap and safe seed later
│   ├── tests/
│   ├── .env.example
│   └── package.json
└── docs/                        # Architecture and API contracts
```

Keep modules cohesive (`routes`, `controller`, `service`, `model`, `validation` as needed), but do not generate empty files for every future feature.

## 7. Implementation phases and acceptance gates

### Phase 1 — Foundation (NEXT)
- Backend isolated under `server/` using ESM; Express app factory / app-server separation.
- Validated environment config; MongoDB connection and graceful shutdown.
- Request ID, JSON request-size limit, Helmet, allowlisted CORS, rate limit, basic logging, consistent 404 and error responses.
- `GET /api/v1/health` and `GET /api/v1/ready` with meaningful operational semantics.
- Testable handlers with automated tests; `.env.example`; concise README and example curl requests.
- **No content CRUD, no authentication, no frontend changes in this phase.**

### Phase 2 — Content models and public/admin service-layer groundwork
- Schemas, indexes, validation, drafts, publication logic, read-only public APIs, admin CRUD layers behind future authentication (not anonymously exposed).
- Idempotent migration, audit report, exact asset paths; preserve hidden independent project and three professional showcase slots.
- Never auto-publish unverified testimonials or conflicting XORA text.

### Phase 3 — Authentication and contact
- Secure owner bootstrap, login/logout/me, server sessions, CSRF, login abuse protection.
- Contact storage, validation, rate limits, email notifications, status workflow.
- All admin mutation endpoints must be protected before externally reachable deployment.

### Phase 4 — Admin UI and uploads
- Code-split protected `/admin/*` React routes for content editing and inbox; authorized image/PDF upload to managed object storage.
- No redesign of 3D public UI.

### Phase 5 — Frontend integration
- Read dynamic approved content through API; loading/error/empty states; preserve GSAP triggers with async content and correct references.
- Showcase must have exactly the expected featured slots or documented fallbacks.
- Blog route and résumé management; safely handle missing assets.

### Phase 6 — Blog/analytics polish
- Admin Markdown editor and publishing; analytics aggregates, privacy controls, sitemap/meta strategy and optional prerendering.

### Phase 7 — Production
- End-to-end verification, API security hardening, backup/restore plan, monitoring, HTTPS, same-origin Nginx reverse proxy, rollback strategy.

## 8. Cross-cutting safeguards and migration rules

1. Preserve current frontend and assets until an integration phase is explicitly approved.
2. Static source content is the migration source of truth; do not fabricate missing URLs, client endorsements, metrics, or technology claims.
3. Migration uses `legacyKey` upserts, has dry-run reporting and repeatable behavior, and never deletes unrelated records.
4. Store consistent order, hidden/featured status, original paths, showcase placement, and 3D model metadata.
5. Public API must not expose unpublished records, admin emails/password hashes, private notes, or moderation flags.
6. Use `npm ci`, tests, and lint where available; report commands and actual results (never claim unrun tests).
7. Review API contracts and security before integrating `/admin` or contact into the public site.
8. User-facing blog and portfolio content must be trustworthy; unverified content remains private until reviewed.

## 9. Decisions requiring implementation-phase input only when unavoidable

- MongoDB local or Atlas connection string (credentials supplied securely via private environment variables, never committed).
- Owner email and initial password, entered privately at bootstrap, not hardcoded.
- S3 bucket and email provider secrets in their later phases.
- Final production hostname and cloud infrastructure at deployment.

These are implementation secrets/deployment choices, **not blockers** for beginning Phase 1 locally.
