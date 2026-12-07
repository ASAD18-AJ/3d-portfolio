# Phase 2 — Content backend completion report

Implemented and verified on **2026-11-22**, following [the Phase 2 specification](codex_phase2_portfolio_cms.md), [approved architecture](portfolio-cms-architecture.md), and [Phase 1 foundation](backend-phase1.md). Phase 3 has not started. There are no mounted admin routes, authentication, sessions, contact handling, dashboard, uploads, blog, analytics, frontend integration, or deployment changes.

## Inspection and compatibility

The actual checkout was inspected before editing, including the existing app/router/configuration/security/error code and all Phase 1 tests, the static constants, showcase and project list, skills/Three.js components, Hero/Footer, and physical assets. The existing data module is a pure ESM export and can be imported by Node without a browser. It currently supplies 3 professional projects, 4 independent projects (one hidden), 3 experiences, 30 skills, 6 testimonials, and the requested settings arrays. Exact mapping and review flags are in [the migration review](content-migration-review.md).

The existing backend owns an isolated Mongoose instance. Phase 2 exposes its existing connection to model/repository factories rather than opening a global/default connection. The app still does not connect or listen when imported. The router receives an injected repository for deterministic tests. Content requests fail safely with 503 if no usable repository/connection is available; health/readiness behavior is unchanged.

The Phase 1 404 regression test previously included `/projects`, which is now implemented. That assertion was moved to the still-unimplemented `/blog/posts`; the rest of its safe-error assertions remain. All 33 Phase 1 test cases continue to pass as part of the full suite. API error details were extended only with sanitized validation field paths and issue codes, without submitted values.

## Models, validation and indexes

All five collections have strict Mongoose schemas, Zod record/input validation, timestamps, enum/type/size limits, optimistic concurrency support, and conservative lifecycle fields: `status`, `reviewStatus`, `hidden`, `isDeleted`, `sortOrder`, and `reviewFlags`. Legacy identity, source order, original project ID, and source fingerprint are private trace data. Schemas reject invalid publication states, including unresolved review flags. Optional skill scale/rotation and optional experience dates receive no invented defaults.

| Collection | Implemented content and declared indexes |
| --- | --- |
| `projects` | Original text, tags, asset/link fields, hidden/featured state, private legacy CSS and content note; slug/category, source ID/key, showcase slot, safe presentation token. Unique `slug`; partial unique string `legacyKey`; common public-order index; category/public-order index; partial unique active approved/published professional `showcaseSlot`. |
| `experiences` | Company/title/location, exact display date, review, image/logo paths, responsibilities, nullable optional actual dates. Partial unique string `legacyKey`; common public-order index. |
| `skills` | Name, discriminated model/image/text fields, optional finite scale and exact 3-number rotation, safe display token and private legacy size. Partial unique string `legacyKey`; common public-order index. |
| `testimonials` | Original endorsement fields, optional role/company, explicit verification status. Partial unique string `legacyKey`; common public-order index; verification/public-order index. |
| `site_settings` | Exact requested arrays, optional structured hero/about/résumé/SEO fields. Unique immutable `singletonKey: portfolio`; schema version 1. |

There are **13 explicitly declared indexes**, in addition to MongoDB's normal `_id` indexes. The common public-order index is `(status, reviewStatus, hidden, isDeleted, sortOrder, _id)`. The project category index prefixes that sequence with `category`; the testimonial verification index prefixes it with `verificationStatus`. Source identity indexes use `partialFilterExpression: { legacyKey: { $type: 'string' } }`, permitting multiple missing/null identities while enforcing actual legacy keys.

All content schemas disable `autoCreate`, `autoIndex`, and command buffering. Read-only inspection does not create collections or indexes. Local seed apply explicitly calls additive `createIndexes`; it never uses `syncIndexes` or drops an index. Future production index provisioning remains an explicit maintenance/deployment task. Unique constraints require the indexes to be provisioned, rather than being treated as ordinary field validators, consistent with [Mongoose's validation documentation](https://mongoosejs.com/docs/validation.html) and [MongoDB partial-index semantics](https://www.mongodb.com/docs/manual/core/index-partial/).

## Public API contract

| Method and path | Behavior |
| --- | --- |
| `GET /api/v1/projects` | Optional category professional/independent; page 1–1000 (default 1), limit 1–50 (default 12); ascending sortOrder then _id; page/limit/total/totalPages metadata |
| `GET /api/v1/projects/:slug` | Validated lowercase slug; public record or 404 |
| `GET /api/v1/experiences` | Public ordered array, capped at 200 |
| `GET /api/v1/skills` | Public ordered array, capped at 200; optional model metadata preserved |
| `GET /api/v1/testimonials` | Verified public ordered array, capped at 200 |
| `GET /api/v1/site-settings` | Public singleton or 404, including when a draft singleton exists |

The existing `GET /api/v1/health` and `GET /api/v1/ready` remain intact. Express also supplies HEAD; CORS preflight behavior is retained. There are no POST/PATCH/PUT/DELETE content handlers, no mounted admin controller, and no temporary key bypass.

Every content read requires `status=published`, `reviewStatus=approved`, `hidden=false`, `isDeleted=false`, and an empty review-flag array. Projects additionally need a missing/empty content note; testimonials require `verificationStatus=verified`. Direct slug lookup uses the same visibility predicate as listing. Unknown filters, duplicate query keys, invalid bounds/categories/slugs and injection-shaped queries receive standardized 400 errors. Other list endpoints and singleton/detail reads accept no query parameters.

Success retains `{ success: true, data, meta? }`; failures retain `{ success: false, error: { code, message, details? }, requestId }`. Public records expose a string `id` and allowlisted content fields. Database inclusion projections and a second DTO allowlist prevent source identities, private moderation data, legacy CSS, hashes, version fields or unexpected metadata from escaping; settings also have nested allowlists. An empty published collection returns `[]`. An unavailable content database returns 503 `CONTENT_UNAVAILABLE`, while missing/nonpublic content returns 404 `NOT_FOUND`. Client errors and logs never include raw database exceptions or submitted secret values.

## Internal administration surface

`createAdminContentService(kind, repository)` is not imported by any route/controller. It supplies create, update, approve, publish, unpublish, and soft archive; ordered collections also support versioned per-record reorder. Testimonials have a separate verify action. Settings are singleton content, not reorderable records.

Creation starts draft/pending. Source metadata, arbitrary CSS, lifecycle escalation, and testimonial verification cannot be injected through editable inputs. Every existing-record mutation requires the current `{ version }`. A complete merged record is validated, then replaced atomically under an `_id + __v` predicate with an incremented version. Conflicting edits fail with 409 `VERSION_CONFLICT`; unique-index violations produce safe conflicts. This explicit compare-and-swap extends the schemas' [Mongoose optimistic concurrency setting](https://mongoosejs.com/docs/guide.html#optimisticConcurrency).

Editing or reordering resets publication/review, and editing an endorsement also revokes verification. Approval requires explicitly resolving all review flags; testimonials must first be verified. XORA cannot be approved while its conflict note or placeholder URL remains. Publishing separately checks approval, review flags, visibility, verification and full model invariants. Archive keeps the stored record and immutable identity while removing it from public access. There is no hard-delete or seed-update shortcut.

Phase 3 must add owner sessions, authorization and CSRF protection before mounting a write controller. Content review and publication remain explicit future owner decisions, not migration side effects.

## Migration proof

The default CLI imports current constants and checks local assets without reading `.env` or connecting. It reports **47 proposed records, 17 warnings, 0 conflicts, and 0 writes**, explicitly marking existing database duplicates as uninspected. Optional database inspection/apply accepts only explicit credential-free loopback disposable database URIs; production and remote/SRV targets are rejected. See [the migration review](content-migration-review.md) for the exact source mapping, warnings, commands and review queue.

The real local MongoDB smoke check invokes the actual seed CLI. It proved zero collection creation during read-only inspection; apply inserted 47 records with counts 7 projects / 3 experiences / 30 skills / 6 testimonials / 1 singleton. After an internal service edit, repeat apply inserted 0 and skipped 47 without changing the edited document, version or timestamps. It also proved duplicate slug/legacy-key/singleton rejection, one winner for competing versioned edits, and actual MongoDB public filtering/projection. An isolated publication fixture exercised the public GET contract; the seed itself always imported drafts. Hidden/XORA/unverified content remained inaccessible.

The runner then rechecked connection loss, readiness 503, continued liveness, reconnection, shutdown, and failed unavailable-database startup. It stopped only its own temporary MongoDB processes and removed their temporary data. No production credentials or existing owner database were used. OS delivery of SIGINT/SIGTERM was not tested.

Migration preflights source and database identity/slug conflicts before index/data writes. It never overwrites existing records, including edited or archived ones. The apply run is not a cross-collection transaction; a later failure can leave earlier safe inserts in place, which reruns skip. No update/force mode exists. Identity-bearing changes in future static source may propose new records and require review of the dry run.

## Actual commands and results

Backend checks used the existing isolated Node **v24.22.3** runtime and npm **10.8.2**. No new dependency was added and `server/package-lock.json` is unchanged. The host's default Node remains v20.19.4; the explicit invocation avoids its PowerShell npm wrapper selecting that unsupported backend runtime.

From `server/`, npm subcommands below were invoked through this prefix:

```powershell
$env:PATH = (Resolve-Path -LiteralPath .local-tools/runtime/node_modules/node/bin).Path + [IO.Path]::PathSeparator + $env:PATH
& .\.local-tools\runtime\node_modules\node\bin\node.exe 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' test
```

| Location / command | Actual result |
| --- | --- |
| `server`: `npm ci --offline --cache D:\porflio\3d-portfolio\server\.local-tools\npm-cache --no-audit --no-fund` | Exit 0; clean install from existing lockfile, 200 packages |
| `server`: `npm test` | Final exit 0; **84 passed, 0 failed, 0 skipped**, runner duration 1540.5027 ms |
| `server`: `npm run lint` | Exit 0 after correcting one unused assignment in a new migration test; no remaining backend lint findings |
| `server`: `node scripts/seed-portfolio.js` | Exit 0; source-only dry run, 47 proposed records, 17 warnings, 0 conflicts/writes |
| `server`: `npm run --silent seed:portfolio` | Exit 0; repeated default dry run after private environment setup, same counts and zero writes; ignored private credentials are not used |
| `server`: `npm run test:smoke -- 'C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe'` | Final exit 0; disposable real MongoDB CLI dry-run/apply/reapply, index/concurrency/projection and Phase 1 lifecycle checks passed |
| root: `npm run build` | Exit 0; Vite 7.1.9, 690 modules, built in 9.15 s; >500 kB bundle warning remains |
| root: `npm run lint` | Exit 1 solely for unchanged `src/components/NavBar.jsx:9`, unused `isScrolled`; out of scope |
| root: `git diff --exit-code -- src public index.html vite.config.js package.json package-lock.json eslint.config.js` | Exit 0; protected frontend/root tooling unchanged |
| root: SHA-256 baseline comparison | All **121** protected frontend/asset/root-tooling files unchanged |
| root: `git diff --check` and `git status --short --untracked-files=all` | Checked; implementation additions remain uncommitted; no tracked frontend changes |
| root: `git check-ignore server/.env` | Exit 0; private backend environment is ignored |
| `server`: direct `loadEnv()` validation without connect | Exit 0; private configuration validates without opening MongoDB or printing values |

The normal suite covers models/enums/limits/index declarations, all actual source records, skill type/rotation handling, visibility on lists and slugs, field allowlists, query validation, missing content, singleton behavior, internal publication/verification/concurrency, mutation-route inaccessibility, dry-run zero writes, repeatability/edit preservation, mapping/asset warnings, and migration conflict/URI safeguards. It uses Node's runner, Supertest and a mockable repository; no cloud credentials, MongoDB binary download, or running database is required. The separate smoke prerequisite is a locally installed `mongod` executable.

Process-spawning checks and Vite builds used execution permission outside the restricted process sandbox, as in Phase 1. No deployment or production connection was performed. Root lint and bundle warnings were left untouched under the frontend boundary.

## Exact implementation files

**27 added project files:**

```text
docs/backend-phase2.md
docs/content-migration-review.md
server/scripts/seed-portfolio.js
server/src/migration/migrate.js
server/src/migration/source.js
server/src/modules/content.js
server/src/modules/experiences/experience.model.js
server/src/modules/experiences/experience.validation.js
server/src/modules/projects/project.model.js
server/src/modules/projects/project.validation.js
server/src/modules/shared/admin.service.js
server/src/modules/shared/model.js
server/src/modules/shared/public.service.js
server/src/modules/shared/repository.js
server/src/modules/shared/validation.js
server/src/modules/site-settings/siteSettings.model.js
server/src/modules/site-settings/siteSettings.validation.js
server/src/modules/skills/skill.model.js
server/src/modules/skills/skill.validation.js
server/src/modules/testimonials/testimonial.model.js
server/src/modules/testimonials/testimonial.validation.js
server/src/routes/content.routes.js
server/tests/content.api.test.js
server/tests/content.models.test.js
server/tests/content.services.test.js
server/tests/migration.test.js
server/tests/support/contentFixtures.js
```

**11 modified project files:**

```text
docs/backend-roadmap.md
server/README.md
server/package.json
server/scripts/smoke-local.js
server/src/app.js
server/src/config/db.js
server/src/middleware/errorHandler.js
server/src/routes/index.js
server/src/server.js
server/src/utils/ApiError.js
server/tests/errors.test.js
```

Phase 1 files were still untracked at the start, so a pre-edit SHA-256 manifest was used to distinguish Phase 2 modifications from existing additions. Source specification/architecture and the historical Phase 1 report remain unchanged. Nothing was committed.

With explicit owner approval during this work, the credential-bearing connection value entered in `.env.example` was preserved in **ignored `server/.env`**. The example was restored byte-for-byte to its original safe placeholder content. Private values were not printed or used for seeds/tests; configuration validation did not open a connection. That private local file is separate from the 38 version-eligible project changes above.

Generated `dist/` and `server/node_modules/` are ignored. Ignored validation artifacts under `server/.local-tools/` include `phase2-baseline.json`, `phase2-file-changes.json`, `phase2-dry-run.json`, and `phase2-smoke.log`; these are not application source or credentials.

## Remaining limits and Phase 3 gate

**Ready for Phase 3 approval. Phase 3 is not implemented.** Backend acceptance checks passed; the inherited frontend lint error is not a backend blocker. Imported data still requires owner review, and future frontend integration requires exactly three approved showcase slots or an explicit fallback. Current default public collections are intentionally empty.

Other limits are explicit: per-process rate-limit counters, deliberately disabled proxy trust, a 200-record cap on nonproject lists, manual production index provisioning, no cross-collection migration transaction or seed-update mode, no Atlas/production network validation, no deployment acceptance, and no OS signal-delivery test. No dependency-vulnerability audit was claimed. Production migration/configuration and publication decisions remain later work under the approved architecture.

Stop here until Phase 3 is approved.
