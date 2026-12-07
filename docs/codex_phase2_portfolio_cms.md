# Codex — Phase 2: Portfolio CMS Content Backend

## Role and objective

Act as a senior backend engineer working in my **existing** 3D portfolio monorepo. Phase 1 has been reported complete: Node 24, Express, MongoDB/Mongoose connectivity, Zod environment configuration, `/api/v1/health`, `/api/v1/ready`, middleware, and 33 passing tests.

Implement **only Phase 2: content models, safe public read APIs, admin-ready service functions (NOT publicly mounted), and a non-destructive migration from the portfolio's existing static content.** Do not proceed to Phase 3. Keep the public React/Three.js frontend untouched.

## Read before writing code

1. Inspect the actual current repository, not an earlier ZIP or assumptions. Read `server/src/app.js`, `server/src/routes/index.js`, existing config, error/security middleware, `server/package.json`, and tests.
2. Read available `docs/portfolio-cms-architecture.md`, `docs/backend-phase1.md`, and `docs/backend-roadmap.md`. If the architecture file has a different name, locate it rather than inventing it.
3. Inspect `src/constants/index.js`, `src/sections/ShowcaseSection.jsx`, `src/sections/AllProjects.jsx`, `src/sections/TechStack.jsx`, `src/components/Models/TechLogos/TechIcon.jsx`, and existing public assets. Do not edit these.
4. Before implementation, produce a brief verified source-data mapping and note any incompatibilities with Phase 1 design. Preserve its existing module conventions and response envelopes.

## Phase 2 deliverables

### A. MongoDB models and validators

Create cohesive modules under `server/src/modules/` for the following entities. Use Mongoose schemas and Zod input/query validators. Include timestamps, field caps, enum checks, and appropriate indexes. Avoid premature empty placeholder modules.

**Projects**
- Preserve `title`, `description`, `longDescription`, `tags`, `imagePath`, `projectLink`, `featured`, `hidden`, `backgroundColor`, `mark`, `caption`, `contentNote` as applicable.
- Add `slug`, `category` (`professional` | `independent`), `legacyKey`, `status` (`draft` | `published`), `reviewStatus`, `sortOrder`, optional `githubLink`, optional `gallery`, and optional `showcaseSlot` (`primary` | `secondary` | `tertiary`).
- Unique indexes for `slug` and for non-null `legacyKey`. Reject ambiguous/colliding slugs deterministically; do not silently overwrite records.
- `legacyKey` must distinguish string IDs for professional work from numeric IDs for independent projects (e.g. `professional:innovora` and `independent:2`).
- The current `ShowcaseSection.jsx` expects exactly three ordered professional work items; preserve `primary`, `secondary`, and `tertiary` mappings, and document that frontend integration remains blocked until there are exactly three approved/published showcase items or an explicitly designed fallback.
- Use only approved presentation tokens if accepting new admin-supplied style values; preserve original `backgroundColor` as legacy data without permitting arbitrary injected CSS to flow through future admin interfaces.

**Experiences**
- Preserve `company`, `title`, `location`, `review`, `imgPath`, `logoPath`, `responsibilities`, and the original display date as `dateDisplay` (map source `date` exactly).
- Optional actual dates are nullable; do not invent them.
- Add `legacyKey`, `status`, `sortOrder`, timestamps, and appropriate indexes.

**Skills**
- Model entries from `techStackIcons`: `name`, `type` (`model` | `img` | `text`), `modelPath`, `imgPath`, `mark`, `scale`, optional 3-number `rotation`, `status`, `sortOrder`, `legacyKey`.
- Type-specific validation: model needs its model path; image needs its image path; text needs its text representation. Retain missing optional values as missing; do not silently invent numeric scale or rotation that changes render behavior.
- Keep `.glb` models and images in `public/`, not MongoDB binary fields.

**Testimonials**
- Preserve `name`, `mentions`, `review`, `imgPath`, plus `verificationStatus` (`unverified` | `verified`), `status`, `sortOrder`, `legacyKey`.
- All imported existing testimonials must be **draft + unverified** by default; never automatically publish fictional or unconfirmed endorsements.

**Site settings**
- Use a well-validated singleton document for `words`, `abilities`, `logoIconsList`, `counterItems`, `techStackImgs`, `socialImgs`, `navLinks`, and hero/about/resume/SEO config that is actually present or safely optional.
- Preserve original array order and values. Do not invent social handles, counters, employment metrics, résumé URLs or other claims.
- Flag unsubstantiated client/retention counters and social platform-homepage URLs for manual review. Do not mistake these for validated profile links.
- Version or uniquely identify the singleton to avoid accidental duplicates.

### B. Public read endpoints only

Mount these under the existing `/api/v1` router:

- `GET /projects` with bounded pagination (`page`, `limit`), allowlisted `category`, stable order by `sortOrder` then `_id`, and metadata.
- `GET /projects/:slug`.
- `GET /experiences`.
- `GET /skills`.
- `GET /testimonials`.
- `GET /site-settings`.

Continue using the established success shape `{ success: true, data, meta? }` and existing safe error envelope. Decide and document the singleton's not-found response (e.g. 404), then test it.

**Public content filter is mandatory:** no draft, hidden, unverified, deleted, or unapproved content may leak. Use explicit publication/review predicates, safe field projections, and an allowlist of returned fields. Never expose `legacyKey`, internal moderation notes, admin data, or unpublished records from public APIs. Return normalized/consistent shapes without silently mutating source content.

All Phase 2 endpoints are GET only. Do not create externally reachable `POST`, `PATCH`, `PUT`, or `DELETE` content routes. Authentication is deferred to Phase 3.

### C. Admin-ready service layer, but no public admin routes

Write modular, testable internal service functions for creating, editing, publishing, reordering, and deleting/archiving records (as relevant). Test them directly with fixtures/mocks or a test database. Do not mount their controllers/routes in Express yet; they must remain inaccessible over HTTP until Phase 3 owner sessions and CSRF protections exist. Avoid any temporary bypass such as `x-admin-key` or dev-only unprotected mutation routes.

Implement robust validation, uniqueness/conflict handling, optimistic concurrency where reasonable, and explicit publication/verification invariants. In particular, testimonials cannot become public until verified, and XORA's conflicting project description must be held for review.

### D. Safe, idempotent migration script

Create a script such as `server/scripts/seed-portfolio.js` that reads the **existing** frontend constants as the migration source of truth. Do not edit or parse fragile source text with regex if there is a reliable way to import it; explain chosen approach and ensure the script has no browser/DOM dependency.

Required behavior:
1. **Dry run by default.** Show proposed inserts, duplicates, missing assets, visibility decisions, warning flags, and intended collection counts without writing anything.
2. An explicit `--apply` flag inserts missing records by stable `legacyKey`/singleton identity. Do not delete or truncate any collection; do not overwrite manually edited records on subsequent runs.
3. Rerun without duplicating records. Updating existing seeded content must require a separate explicit option and must not clobber previously edited/admin-managed data without safeguards.
4. Preserve professional work (3 items), independent projects (4 active objects including the hidden one), experiences (3), skill entries (all current `techStackIcons`), testimonials (all current entries but draft/unverified), and relevant settings arrays.
5. Preserve project IDs, all paths, exact source text, tags, order, `hidden`, `featured`, `showcaseSlot`, date display strings, and model-specific metadata in traceable fields. Commented-out projects must not become records.
6. Flag XORA's title/content conflict and keep it draft/pending review. Flag questionable testimonial data, counter claims, placeholder `#` URLs, generic social URLs, and paths that do not match physical assets. **Report asset mismatches rather than silently changing paths.**
7. For all other imported content, use a documented conservative publication policy. Prefer `draft` + pending owner review when provenance or approval is uncertain. The current frontend remains static and unaffected in this phase, so there is no need to expose unreviewed content through public API immediately.
8. Provide an import report with counts, skipped entries, warnings, and examples. Never print secrets.

### E. Tests

Keep all existing Phase 1 tests passing. Add tests covering:
- Each collection's schema and invalid values, enums, indexes/slug uniqueness as feasible.
- Exact type-specific skill validation, including 3D rotation.
- Public project listing/category/pagination, stable ordering, and slug lookup.
- Draft/hidden/unapproved/unverified content never returned (including direct slug lookup).
- Public response field allowlist (no internal fields, hash, or private metadata).
- Missing record handling, bad queries, and standardized API errors.
- Site settings singleton behavior.
- Dry-run causes zero writes; apply is repeatable and does not overwrite existing edits or duplicate records.
- Source counts and migration mapping/asset warnings.
- HTTP boundary: no unauthenticated content mutation route exists; POST/PATCH/DELETE to planned admin paths are not exposed.

Tests must run without cloud DB credentials. Prefer existing test infrastructure and mockable repositories; if using an in-memory MongoDB setup, document whether its binary download is a prerequisite. Be truthful about what was run. An additional local real-MongoDB smoke test is welcome but not a substitute for deterministic tests.

### F. Documentation

Add/update:
- `docs/backend-phase2.md` — actual files, design choices, API contracts, tests, limitations.
- `docs/content-migration-review.md` — source-to-collection mapping, seed commands, counts, warnings, review queue, publication decision.
- `server/README.md` — commands and endpoint examples.
- `docs/backend-roadmap.md` — reflect actual progress without changing Phase 3 boundaries.

Explain how a future Phase 3 administrator safely approves and publishes data. Do not change previous architecture decisions without clearly documenting the trade-off.

## Hard boundaries

- Do NOT modify `src/`, `public/`, `index.html`, Vite configuration, root frontend dependencies, assets, animations, or JSX.
- Do NOT implement admin login, cookies, sessions, contact API, email, admin React dashboard, uploads, blog/analytics, or deployment in this phase.
- Do NOT expose unprotected write APIs.
- Do NOT change Node 24 compatibility or break Phase 1 health/readiness endpoints, logging, rate limits, and error format.
- Do NOT add bogus content, external URLs, fake client reviews, or make misleading accuracy claims.
- Do NOT mutate production data or use production database credentials for seed/test runs.
- Do NOT claim a passing test you have not executed.

## Acceptance / proof of completion

Run from `server/`:
- `npm ci`
- `npm test`
- `npm run lint`
- A safe dry-run of seed script
- Seed `--apply` **only against an explicitly local/disposable database**, then rerun and verify there are no duplicates or overwritten modifications

Run from root:
- `npm run build`
- `git diff` / `git status` to show the frontend was not changed

If a prerequisite is absent, explain specifically and do not simulate it. The known root lint warning about `src/components/NavBar.jsx` is out of Phase 2 scope. Large bundle warnings are also out of scope.

Finally report the results in this table:

| Item | Result |
|---|---|
| Files added/modified | Exact paths |
| Models and indexes | Exact implemented schema/index summary |
| Public endpoints | Methods and paths |
| Admin write surface | Confirm **not mounted** |
| Seed dry run | Counts and warnings |
| Local seed and idempotency | What was actually tested |
| Tests and lint | Exact commands, counts, results |
| Frontend regression | Build and unchanged frontend files |
| Remaining risks | Honest blockers and review flags |
| Phase 3 readiness | Ready / Blocked with reasoning |

**Stop at Phase 2. Wait for approval before Phase 3.**
