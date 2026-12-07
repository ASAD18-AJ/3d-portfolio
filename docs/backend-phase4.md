# Phase 4 · React admin dashboard

Implemented November 28, 2026. The dashboard at `/admin` manages the existing Phase 3 CMS through its owner APIs. This phase used mocked browser data and the existing disposable MongoDB backend suite. Phase 5 remains pending approval.

## Features

- The owner can sign in, restore a session on refresh or a direct link, and sign out. A protected API response of 401 clears the dashboard and returns to sign-in. A rejected CSRF request preserves the form and asks the owner to review and confirm it again.
- Overview cards use API list totals for active projects, published and draft projects, experiences, skills, contact inquiries, and unread inquiries. Pending review sums `reviewStatus=pending` across the four collections and the settings singleton. Archived content is excluded. A missing settings singleton contributes zero and a failed read surfaces an error.
- Projects, experiences, skills and testimonials have paginated lists, detail views, typed create and edit forms, and explicit review, publication, sort-order and soft archive actions. Testimonials also have an explicit verification step.
- Site settings supports creation, editing and publication review of the singleton. Nested forms cover hero, about, metadata, existing résumé path, hero words, abilities, logo strip, counters, technology images, social links and navigation.
- The inbox shows messages and owner notification state. The owner can change message status, edit internal notes, and retry eligible notifications. The UI displays the returned delivery state because an accepted retry can still fail or be disabled.
- The responsive dark layout includes collapsible navigation, keyboard focus styles, native modal confirmations, status badges, skeletons, error messages, empty states and toast feedback. At narrow widths, tables scroll within a labeled region.

## Frontend architecture

Vite builds `index.html` for the public portfolio and `admin/index.html` for the dashboard. The admin has its own React root and stylesheet. The entries share the React bundle, and each loads its own application code. The Vite dev and preview middleware directs admin HTML requests to the admin entry. Admin navigation uses browser History and supports back, forward and direct links. React Router was unnecessary for this route set.

`AdminApp.jsx` owns the session and layout. `api.js` handles the Phase 3 envelope, aborts, request IDs, credentialed fetches and CSRF. `hooks.js` handles resource loads and version conflicts. `content.js` describes editable fields and client validation. Reusable form controls render nested lists, optional fields and model rotation controls. Phase 3 remains authoritative for validation and action eligibility.

The forms send only allowed fields. Edits send only changed fields plus the loaded version. Imported source identities and legacy fields remain read-only. An untouched slug, image path, showcase slot, order, scale or rotation is preserved. Changing a skill type explicitly clears the old type-specific fields as part of the confirmed save. Changing a project slug is an explicit edit that changes its public API URL.

When a versioned write returns `VERSION_CONFLICT`, the UI fetches the current detail, pauses writes, and shows the server version and fields alongside the unsaved form. The owner can discard edits and explicitly load the new snapshot, then reapply changes after review. If the detail is unavailable, the owner can discard and return to the list. The UI never silently substitutes a new version or replays a failed mutation.

## API inventory

Paths are relative to `/api/v1/admin`. The existing JSON success envelope supplies `data` and list `meta`. Errors display the supplied safe message and request ID when present.

| Method | Path | Dashboard use |
|---|---|---|
| GET | `/auth/me` | Restore the owner session |
| GET | `/auth/csrf` | Initialize the pre-login session and obtain a token for the active session |
| POST | `/auth/login` | Submit `{ email, password }` with CSRF |
| POST | `/auth/logout` | Revoke the owner session |
| GET, POST | `/{projects,experiences,skills,testimonials}` | List or create draft records |
| GET, PATCH, DELETE | `/{projects,experiences,skills,testimonials}/:id` | Detail, sparse edit with `{ version, data }`, or soft archive with `{ version }` |
| POST | `/{projects,experiences,skills,testimonials}/:id/approve` | Explicit `{ version, resolvedFlags }` |
| POST | `/{projects,experiences,skills,testimonials}/:id/{publish,unpublish}` | Confirmed transition with `{ version }` |
| POST | `/{projects,experiences,skills,testimonials}/:id/reorder` | Confirmed `{ version, sortOrder }` |
| POST | `/testimonials/:id/verify` | Verify attribution with `{ version }` |
| GET, PATCH | `/site-settings` | Read or edit `{ version, data }`. Create with `version: null` after a missing singleton response |
| POST | `/site-settings/{approve,publish,unpublish}` | Versioned settings transitions. Approve includes resolved flags |
| GET | `/messages` | List inquiries and obtain total and unread counts |
| GET, PATCH | `/messages/:id` | Read detail or change status and internal note with the current version |
| POST | `/messages/:id/retry-notification` | Confirm retry with an empty JSON object |

Collections use `page`, `limit`, `status`, `reviewStatus`, `hidden`, `includeArchived`, `sort`, and `direction`. Only projects send `category`. Inbox filters use `status` and `notificationStatus`, and the server supplies newest-first ordering. Unread means `status=new`. The UI never marks a message read merely by opening it. Settings has no archive or reorder action. Archived collection records appear in the list when requested because their detail route returns 404.

## Session and configuration

1. The dashboard calls `GET /auth/me` on mount. Private routes render only after successful restoration or login.
2. Login obtains a session-bound CSRF token, then submits credentials with `X-CSRF-Token` and `credentials: "include"`. The browser supplies the request Origin and manages the HttpOnly session cookie. The password is cleared from the form on submission and is never persisted.
3. Login regenerates the backend session. The UI clears its pre-login token and fetches the regenerated session’s token before the next mutation. All admin requests use credentialed fetches. The token is held in memory only.
4. A protected 401 clears the in-memory session and returns to sign-in. A login 401 displays invalid credentials. A `CSRF_INVALID` 403 clears the stale token and requires a new user-confirmed attempt. Other 403 responses surface the backend refusal when the browser makes its response available. A browser-blocked CORS response is shown as a connection error. Logout requires confirmation and clears local state after backend success or a protected 401.

For local development, follow the disposable database and owner bootstrap steps in the [Phase 3 runbook](backend-phase3.md#owner-bootstrap-and-api-examples). Start the frontend at the exact origin allowed by the backend. The default Vite development API location uses the frontend hostname and port 3001. For the port 8000 example in Phase 3, use this process-only override from the repository root:

```powershell
$env:VITE_ADMIN_API_ORIGIN = 'http://localhost:8000'
npm run dev -- --host localhost --port 5173 --strictPort
```

Open `http://localhost:5173/admin`. Use the same hostname for both services so the SameSite=Lax cookie can be used. Set the backend's exact `CORS_ORIGIN` to `http://localhost:5173` in that example. Keep runtime secrets server-side. The optional frontend variable is a public origin only, with no path, slash at the end, or credentials. Vite includes frontend environment variables in the client bundle. [Vite environment documentation](https://vite.dev/guide/env-and-mode)

By default, the production build uses same-origin `/api/v1/admin`. A production host must serve `/admin` and admin deep links from `dist/admin/index.html`, serve the generated assets, and route `/api/` to the backend. For a separate same-site HTTPS API host, supply the exact `VITE_ADMIN_API_ORIGIN` at build time and allow the deployed frontend origin in backend CORS. The Phase 3 cookie and proxy requirements still apply. Verify the deep link fallback, forwarding and cookies in the actual deployment.

## Files

20 files added.

```text
admin/index.html
src/admin/main.jsx
src/admin/AdminApp.jsx
src/admin/admin.css
src/admin/api.js
src/admin/content.js
src/admin/ContentPages.jsx
src/admin/forms.jsx
src/admin/hooks.js
src/admin/Inbox.jsx
src/admin/mutations.jsx
src/admin/Overview.jsx
src/admin/ui.jsx
tests/admin/browser.test.mjs
tests/admin/contracts.test.mjs
tests/admin/mock-api.mjs
docs/backend-phase4.md
docs/phase4-screenshots/phase4-login.png
docs/phase4-screenshots/phase4-mobile.png
docs/phase4-screenshots/phase4-overview.png
```

4 files modified.

```text
vite.config.js
package.json
package-lock.json
docs/backend-roadmap.md
```

Playwright Core is a test-only dependency. The browser suite uses installed Chrome or Edge on Windows, or an executable supplied with `ADMIN_BROWSER_PATH`. No production dependency was added.

## Tests and evidence

| Command and directory | Observed outcome |
|---|---|
| `npm test` in `server/` with Node 24 | **136 passed**, 0 failed, 0 skipped. Real database tests launched disposable loopback MongoDB with mocked SMTP |
| `npm run lint` in `server/` with Node 24 | Passed |
| `npm.cmd run lint` from the root | Exit 1 on existing `src/components/NavBar.jsx:9`, unused `isScrolled`. No admin lint errors |
| `npx.cmd --no-install eslint src/admin vite.config.js` from the root | Passed |
| `npm.cmd run build` from the root with Node 20.19.4 | Passed. Vite emitted separate admin and public entries and reported the existing public large-chunk warning |
| `npm.cmd run test:admin` from the root after the build | **10 passed**, 0 failed, 0 skipped in 22.69 seconds. Seven browser scenarios and three contract tests |

Backend commands used the existing isolated Node 24 executable and system npm CLI:

```powershell
# From server/
$env:PATH = (Resolve-Path -LiteralPath .local-tools/runtime/node_modules/node/bin).Path + [IO.Path]::PathSeparator + $env:PATH
& .\.local-tools\runtime\node_modules\node\bin\node.exe 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' test
& .\.local-tools\runtime\node_modules\node\bin\node.exe 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' run lint
```

The browser suite serves the built files on loopback and intercepts Phase 3 API requests. Its test-only responses include HttpOnly cookies, session rotation and CSRF checks. It exercises route guarding, invalid login, restoration, expiry, logout, failure and conflict recovery, all five content forms, testimonial verification and publication, sort order, soft archive, inbox updates and retry. The contract tests check API origin parsing and sparse payload protection. Chrome 158.0.8127.88 used only synthetic owner and visitor data. The full build was tested with `ADMIN_SCREENSHOT_DIR=docs/phase4-screenshots`. [Playwright API mocking](https://playwright.dev/docs/mock)

Visual evidence from the test fixture:

- [Desktop sign-in](phase4-screenshots/phase4-login.png)
- [Desktop overview](phase4-screenshots/phase4-overview.png)
- [Mobile overview at 390 px](phase4-screenshots/phase4-mobile.png)

The public browser check loads the landing page, navigation, hero and contact WebGL canvases, work section and contact inputs. The test uses the existing local GLB files and test-only responses for the external Draco decoder and HDR lighting assets. It checks that loading the public page requests neither admin code nor the admin API. It exercises scroll-dependent navigation. It does not compare animation frames or send EmailJS messages. Hash checks found zero differences across 193 pre-existing protected files covering public code and assets, backend and private environment files. Both Atlas databases and outbound email were excluded from functional verification.

## Limitations and Phase 5 readiness

- The backend has no server search, managed uploads, review rejection action, archive restore action or contact delete action. The dashboard uses the existing filters, asset path fields and supported workflows. Phase 4's earlier architecture included managed uploads, which require a backend capability outside this approved scope.
- Phase 3's settings PATCH accepts replacement optional values but cannot clear an existing résumé path to null. The dashboard explains that constraint. An imported placeholder project URL can be removed through the collection PATCH contract.
- Live Atlas owner provisioning, proxy and HTTPS behavior, browser authentication against a deployed backend, SMTP delivery and external 3D asset CDN availability remain unverified. The backend's owner bootstrap remains limited to disposable targets.
- The API-backed dashboard is available for local administration with a provisioned owner. Phase 5 public integration still needs approval, a safe published content plan or showcase fallback, and regression checks for the existing EmailJS and 3D flows. Publishing in this dashboard affects the Phase 3 public API. The public landing page continues using static data.
