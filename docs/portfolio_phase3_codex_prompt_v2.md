# 3D Portfolio CMS — Phase 3 Codex Implementation Brief

**Phase:** 3 — Secure Admin Authentication, Protected Content APIs & Contact Management  
**Status:** Approved for implementation after reported Phase 2.1 completion  
**Scope:** Backend and documentation only. **Do not modify the existing React/3D frontend.**

## 0. Context and confirmed constraints

The repository already has a Phase 1 Express/Node 24 foundation (MongoDB connection, Zod configuration, security middleware, request IDs, logging, safe errors, health and readiness endpoints). Phase 2 reportedly added Mongoose models and 6 public read endpoints for projects, experiences, skills, testimonials, and site settings, along with internal content services, cautious draft-only seeding, version checks and tests.

Reported Phase 2.1 results: 107/107 backend tests pass; 47 source records in an idempotent draft-only seed; 17 content warnings; imported testimonials remain unverified. The read-only Atlas preview subsequently succeeded for `portfolio_cms_dev` with 47 proposed inserts, 0 existing records, 0 conflicts and 0 writes. **No Atlas apply result has been supplied; do not assume Atlas contains any imported documents.** The normal backend `MONGODB_URI` targets `portfolio_cms`; the independent `ATLAS_SEED_URI` targets `portfolio_cms_dev`. Existing frontend files and Three.js animations were unchanged.

**Inspect the actual source before implementation. This brief does not override what is verified in code.** Use the existing module conventions and update this plan if repo facts differ. Do not invent successful tests.


## Phase 2.1 handoff — mandatory database separation

Before implementation, inspect `server/.env` **only through the established config loader or sanitized diagnostic output**; never print connection secrets. The reported settings are:

| Secret | Reported database | Use in Phase 3 |
|---|---|---|
| `MONGODB_URI` | `portfolio_cms` | Normal runtime configuration only; **never use for tests, bootstrap, or writes during this task** |
| `ATLAS_SEED_URI` | `portfolio_cms_dev` | Reserved for Phase 2.1 seeding; **do not access or use during Phase 3** |
| Disposable test URI | Random local temporary database | All integration tests and owner-bootstrap validation |

The last Atlas **read-only preview** validated 47 proposed inserts, 0 existing items, 0 updates, 0 deletes, 0 conflicts and 17 warnings. The Atlas apply was not confirmed. **Treat both Atlas databases as read-only/off-limits for Phase 3.** Before running commands, identify which exact DB they target using masked host and DB name. If the target is not explicitly safe and disposable, do not run them. Never silently rewrite a URI's database path.

The admin dashboard UI is Phase 4, frontend integration is Phase 5, blog and analytics are later phases. Admin content APIs must be usable by a future React dashboard without requiring frontend edits now.

## 1. Main objective

Deliver a **single-owner, securely administered** portfolio backend that supports:

1. Owner login/logout and session verification.
2. Authenticated, authorized content management and safe publication via the Phase 2 service layer.
3. A public contact submission API and private inbox management.
4. Reliable owner email notification on inquiries, without losing a successfully stored message when email delivery fails.
5. Comprehensive security, integration tests, and documentation.

There is no public registration, no public user accounts, no organization/multi-tenancy, and no React admin UI in this phase.

## 2. First: Inspect and plan

Before editing:

- Read `docs/backend-phase1.md`, `docs/backend-phase2.md`, `docs/backend-phase2.1-atlas-seeding.md`, `docs/backend-roadmap.md`, existing architecture/API docs, `server/README.md`, `server/package.json`, `server/.env.example`, and all relevant backend code.
- Inspect Phase 2 model validators, publication flags (`draft`, `pending`, etc.), review/verification rules, hidden-project logic, versioning, index uniqueness, and error/response conventions.
- Check that public read endpoints cannot leak unreviewed/private fields. Retain those filters.
- Document any conflicts or decisions in `docs/backend-phase3.md`.
- Preserve the entire existing test suite, reported as 107 tests after Phase 2.1. Count the current suite from actual output; do not assume an additive number.

## 3. Authentication architecture: single owner with revocable server-side sessions

Use session-based authentication, with a **MongoDB-persisted session store** compatible with the existing Mongoose connection; do not use process memory for production sessions.

- Exactly one owner/admin account, with no public sign-up route.
- Password hash using a secure well-supported algorithm such as Argon2id or bcrypt with a validated work factor. Never store plaintext or reversible passwords.
- Implement a **manual, idempotent bootstrap CLI** to create the first owner. Require password input securely (interactive prompt or protected stdin), with no password in process command-line args, logs, Git, seed data, or committed env files. Do not auto-create an admin from example values at server startup. Clarify how to rotate credentials safely.
- Login should use a consistent invalid-credentials response; rate-limit attempts. Rotate/regenerate session identifier on login; invalidate session on logout.
- Session cookie must be **HttpOnly**, scoped to the application, `Secure` under production HTTPS, and `SameSite=Lax` for the planned same-site custom-domain topology. Use a host-only cookie (no broad `Domain` attribute). Document why cross-site deployments would require a different secure approach.
- Respect proxy headers **only from known trusted proxies**; do not trust arbitrary client-supplied `X-Forwarded-*` values. Ensure correct secure-cookie behavior behind Render/Nginx with a documented, environment-specific trust proxy configuration.
- Enforce session expiry/idle timeout and server-side revocation; ensure MongoDB session cleanup/indexes.
- Never include password hashes, session IDs, cookies, database connection strings, secrets, or raw auth tokens in API responses/logs.
- Validate environment variables with the established config system; require a high-entropy session secret in non-test environments and document secure rotation.

## 4. CSRF, CORS and abuse controls

For every authenticated state-changing route (including logout), use a real, tested **session-bound CSRF token** / synchronizer-token design or an equivalently secure audited mechanism. Provide a safe endpoint for acquiring a CSRF token, including before login if the login route requires it. Also check `Origin` on state-changing requests where feasible. Do not depend on `SameSite` alone as your entire CSRF defense.

- Tight, exact CORS origin allowlist from configuration, and `credentials: true` only for approved origins. No wildcard with credentials.
- Rate limit login and contact submission; preserve the established security middleware. Explicitly analyze whether the existing in-memory rate limiter is acceptable for local development and document limits of multi-instance deployments.
- Keep request body limits and Zod validations; normalize inputs and reject unexpected keys, excessively long strings, malformed addresses and unsafe URLs where relevant.
- No hardcoded credentials or bypass flags in production.

## 5. Endpoint contracts

Keep the existing `/api/v1` convention. Adjust names only when the repo architecture makes a different path preferable; document final contracts.

### Authentication

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/v1/admin/auth/csrf` | Public with appropriate session initialization | Obtain CSRF token for login/admin actions |
| POST | `/api/v1/admin/auth/login` | Public, CSRF and rate limited | Owner login |
| POST | `/api/v1/admin/auth/logout` | Authenticated, CSRF | Destroy session |
| GET | `/api/v1/admin/auth/me` | Authenticated | Sanitized current admin profile |

Return consistent success/error envelopes, correct status codes, and safe error messages. An unauthenticated `/me` must return 401; disallowed admin actions must not be reachable anonymously.

### Protected CMS content management

Mount admin write routes **only behind authentication + authorization middleware**, reusing the Phase 2 validated service layer and its review/version checks. Add only operations supported by the current services and models. Target routes:

| Resource | Proposed admin surface |
|---|---|
| Projects | `GET/POST /api/v1/admin/projects`, `GET/PATCH/DELETE /api/v1/admin/projects/:id` |
| Experiences | `GET/POST /api/v1/admin/experiences`, `GET/PATCH/DELETE /api/v1/admin/experiences/:id` |
| Skills | `GET/POST /api/v1/admin/skills`, `GET/PATCH/DELETE /api/v1/admin/skills/:id` |
| Testimonials | `GET/POST /api/v1/admin/testimonials`, `GET/PATCH/DELETE /api/v1/admin/testimonials/:id` |
| Site settings | `GET/PATCH /api/v1/admin/site-settings` |

Requirements:

- Include private/draft content only for authenticated admins, not in public responses.
- Explicit publish/unpublish or review transitions with strict eligibility rules. Do not make imported drafts public automatically. Require verified testimonials to be publishable.
- Preserve slug uniqueness, showcase slot constraints, ordering, existing 3D configuration, and asset references.
- Preserve optimistic concurrency/version checks on write operations and return a meaningful conflict status.
- For destructive operations, prefer the existing soft-delete/archive semantics, if any; otherwise clearly document delete behavior and avoid accidental cascades.
- Never directly replace trusted service validations with unvalidated `Model.updateOne(req.body)` or mass-assignment.
- Use pagination and constrained sort/filter fields for admin lists.
- Existing public API behavior must remain unchanged for anonymous visitors.

### Contact and inbox

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/v1/contact` | Public, rate limited | Save a valid inquiry |
| GET | `/api/v1/admin/messages` | Admin | Filtered, paginated inbox |
| GET | `/api/v1/admin/messages/:id` | Admin | View inquiry |
| PATCH | `/api/v1/admin/messages/:id` | Admin, CSRF | Change status / add internal metadata |

Contact payload should cover the actual fields used by the existing frontend; inspect the EmailJS form first. Common fields are name, email, message and optional subject. Do not alter the frontend during this phase.

- Add a Mongoose message schema with timestamps, status (`new`, `read`, `replied`, `archived` as appropriate), constrained lengths, and efficient inbox indexes.
- Reject spam by validating input, rate limiting, adding a honeypot-compatible field if practical, and optionally providing an extensible challenge hook; avoid requiring a third-party captcha to run tests.
- Do not disclose the inbox or message contents to the public. Avoid log output containing message text and unnecessary personal information.
- Return a generic successful contact response after durable storage. On email notification failure, **do not discard the saved inquiry or return an ambiguous retry-inducing error**. Record notification status and log a sanitized failure. Document retry/manual recovery behavior.
- Use a clean email provider abstraction (choose one supported provider/configuration, e.g. SMTP or Resend). Mock external delivery in tests. No network email calls from tests.
- Prevent HTML/email-header injection, safely render untrusted text, and allow only configured owner notification recipients. Do not implement an unauthenticated send-email relay.
- Document basic data retention and removal decisions for stored contact information.

## 6. Environment and deployment docs

Extend **only** `server/.env.example` with safe placeholders and explanations for keys actually used (such as `SESSION_SECRET`, email provider credentials, sender/recipient addresses, session TTL). Leave ignored `server/.env` intact and never output its values.

Document:

- Local Vite (`http://localhost:5173`) and Express (`http://localhost:8000`) credentialed requests, CSRF flow and cookie behavior.
- Production recommended same-site custom domains (`portfolio.example.com`, `api.example.com`) **or** same-origin EC2/Nginx `/api` proxying.
- Backend process persistence / Atlas connection requirements.
- Secure owner bootstrap and password rotation.
- API examples using cookie jars and CSRF tokens, without real secrets.
- Any necessary changes to rate limiting for horizontal scaling.

Do not connect to **either real Atlas database (`portfolio_cms` or `portfolio_cms_dev`) from Phase 3 test/seed/bootstrap commands** or modify live data without explicit approval. `server/.env` is ignored and must remain unchanged; `ATLAS_SEED_URI` is never a fallback for app data. Add explicit opt-in guards to CLI bootstrap commands and tests so accidental real-Atlas writes are impossible in automated runs.

## 7. Tests and acceptance criteria

Add robust unit and API tests (including a real disposable MongoDB test where available):

1. Owner bootstrap is safe and idempotent, and never has a default password.
2. Valid login; invalid credentials; rate limited repeated attempts; session regeneration.
3. Unauthorized/anonymous requests to every admin route return 401/403 as designed and do not mutate data.
4. Authenticated operations fail without/with invalid CSRF token and succeed with a valid token.
5. Logout revokes the server-side session; expiration invalidates it.
6. CSRF and CORS restrictions behave as specified, including bad origins.
7. Admin content write workflows use validation, version checks, and proper draft/publish restrictions.
8. Unverified testimonials and hidden/unpublished items never leak through public APIs.
9. Contact validation, anti-spam controls, durable persistence, notification success/failure, private inbox filters/status.
10. Sensitive values are not returned or logged.
11. All existing backend tests pass; backend lint passes; frontend `npm run build` passes.
12. Existing frontend source files, 3D assets, and animation behavior remain unchanged.

If the test suite cannot cover some production behaviors (e.g. HTTPS proxy, real email delivery or Atlas), mark them **untested**, not passed.

## 8. Strict implementation boundaries

- **Allowed:** `server/**`, `docs/**`, and other necessary backend-only config files with a specific justification.
- **Not allowed:** React frontend source, public 3D assets, frontend layout/animations, deployment of live infrastructure, modifying a real Atlas database, adding an admin page/UI, adding blog/analytics/media-upload modules prematurely.
- Do not repair existing unrelated frontend lint warnings in this phase.
- Do not alter the Phase 2/2.1 idempotent seed process, Atlas target restrictions, or draft-only publishing policy.
- Never execute `--apply`, owner bootstrap, or any writes against real Atlas databases in this phase; use disposable/local databases for verification.
- Do not copy the real Atlas URI or credentials into test fixtures, code, docs, logs, or screenshots.
- Do not run broad destructive database commands.
- Stop after Phase 3; do not proceed to Phase 4.

## 9. Additional review gates

- Codex should complete Phase 3 code, then run all tests with isolated database fixtures. Do not claim success if DB target isolation is not proven.
- Confirm that 6 existing public content GET routes still work, with unpublished content hidden.
- Report exactly how cookie auth behaves locally and behind a reverse proxy; do not claim real HTTPS tested without testing it.
- Do not mark unverified testimonials as published, or review-flagged settings as reviewed.
- Contact email tests must be stubbed; real outbound email should not be sent during implementation.

## 10. Mandatory completion report

At completion, produce `docs/backend-phase3.md` containing:

1. Architecture summary and implementation decisions.
2. Exact added/modified files.
3. Auth, admin CRUD and contact API endpoint inventory.
4. Full environment variable names **without secret values**.
5. Local owner bootstrap and login test steps.
6. Tests, commands executed, pass/fail counts, lint and frontend build results.
7. Security test coverage and remaining risks.
8. Atlas, proxy, cookie, email and production items not yet tested.
9. Specific readiness blockers (if any) for Phase 4.

In the final Codex response provide a concise table of deliverables and evidence. **Do not claim production readiness solely from local tests.**
