# Content migration review — Phase 2

Source inspected on 2026-11-22. The source of truth is the checked-out `src/constants/index.js`, imported directly as a pure Node-compatible ES module. No regex extraction, JSX execution, browser/DOM shim, copied data snapshot, or commented-out project import is used. `Math.PI` expressions evaluate as written. Asset existence is checked against physical files with exact filename case, including on Windows.

## Mapping and publication policy

| Source | Collection | Count | Mapping |
| --- | --- | ---: | --- |
| `professionalWork` | `projects` | 3 | String `id` retained as private `sourceId`; `professional:<id>` legacy key; title-derived deterministic slug; source order 0–2 maps to primary/secondary/tertiary |
| `allProjects` | `projects` | 4 | Numeric `id` retained as private `sourceId`; `independent:<id>` legacy key; hidden/featured, text, paths, links, tags, style, notes and order preserved |
| `expCards` | `experiences` | 3 | Company/title-derived legacy key; exact `date` becomes `dateDisplay`; actual dates remain absent |
| `techStackIcons` | `skills` | 30 | Name-derived legacy key; 9 model, 4 image, 17 text; paths, marks, optional scale/rotation retained without numeric defaults |
| `testimonials` | `testimonials` | 6 | Name-derived legacy key; exact source text and images; always draft/unverified |
| Exported settings arrays | `site_settings` | 1 | Unique immutable singleton key `portfolio`, schema version 1 |
| **Total** | | **47** | All draft, pending review, non-deleted; original hidden value preserved |

The singleton preserves `words` (8), `abilities` (3), `logoIconsList` (11), `counterItems` (4), `techStackImgs` (5), `socialImgs` (4), and `navLinks` (5), in exact source order. `expLogos` is not one of the requested settings arrays and is not consumed by the inspected experience section; it is not imported. Hero/about/résumé/SEO fields are modeled as optional. They are not exported by the data module, so the migration does not duplicate hardcoded JSX literals or invent values. The existing Hero résumé link remains untouched.

All records receive `owner_review`, source order, and a SHA-256 fingerprint of their original data. These are private trace fields, not proof that a claim is verified. Stable legacy identities for entries lacking IDs are derived from their existing names/company/title. Changing those identity-bearing constants in a future source revision may propose a new record; inspect dry runs before applying. Admin edits to imported records do not alter their immutable identities and are never overwritten by reruns.

Professional mappings are `professional:innovora → primary`, `professional:recruitment → secondary`, and `professional:crm → tertiary`. Migration refuses a source with a different number of professional entries rather than inventing showcase placement. Future frontend integration remains blocked until exactly three professional showcase items are approved/published and visible, or a fallback is explicitly designed. Phase 2 intentionally exposes no imported content immediately.

Legacy project `backgroundColor` values are stored verbatim but excluded from public responses and admin inputs. The two known colors map to approved `dark`/`cream` presentation tokens. The image skill's `size` is retained privately as `legacySize`; its known size maps to `large-icon`. Future admin interfaces accept only the defined token enums. Original style strings never become arbitrary editable CSS.

## Current review queue

The actual dry run found **17 warnings** and no source identity/slug conflicts:

| Warning | Count | Required review |
| --- | ---: | --- |
| Missing asset | 1 | `independent:1` retains `/images/hairAnalysis.png`, which does not exist. Physical `public/images/hair-Analysis.png` has a different name. Correct the reference or asset deliberately in an approved later change; no path was silently fixed. |
| Placeholder URL | 3 | Independent projects 1, 2, and 3 retain `projectLink: "#"`. Remove or replace through a reviewed edit before publication. No URL was invented. |
| Content conflict | 1 | `independent:3`, XORA AI Video Editor: title and startup-directory description discrepancy. Remains draft/pending with its exact `contentNote`; approval is denied until the note and placeholder URL are resolved. |
| Unconfirmed endorsement | 6 | All existing testimonials remain draft/unverified. Obtain actual confirmation; do not assume source text establishes a real client endorsement. |
| Counter claim | 2 | `Satisfied Clients` (3+) and `Client Retention Rate` (90%) require substantiation. All other source claims still require the general owner review. Values remain unchanged. |
| Generic social URL | 4 | Instagram, Facebook, X, and LinkedIn point to platform homepages. These are not verified owner profile links. Replace with confirmed profiles or deliberately remove them during review. |

The hidden independent project remains hidden even after review; approval does not override visibility. The health prototype's existing disclaimer remains exact. There is no new clinical accuracy claim or automatic content correction.

## Commands and safety

From `server/` using Node 24:

```sh
npm run seed:portfolio
npm run seed:portfolio -- --local-uri "mongodb://127.0.0.1:27017/portfolio_cms_dev"
npm run seed:portfolio -- --apply --local-uri "mongodb://127.0.0.1:27017/portfolio_cms_dev"
```

The first command is source-only: no database connection, no writes, existing database duplicates explicitly not inspected. It reports source duplicates/conflicts, insert-if-absent decisions, source counts, per-record draft/visibility flags, missing assets, and examples. The second command adds read-only existing-record/conflict/count inspection. Schema automatic collection/index creation is disabled, so this inspection creates neither. The final command inserts only absent identities and explicitly creates additive declared indexes. Source conflicts, conflicting manually owned slugs, and pre-existing duplicate identities block apply before data or index writes.

The source-only/local commands above do not read `.env` or process database credentials. Local mode accepts only explicit credential-free loopback URIs with database names `portfolio_cms_dev`, `portfolio_cms_test`, or `portfolio_cms_smoke` (optional underscore suffix). It rejects remote/SRV URIs and URI options. Production names and update/force/drop options remain rejected. No production database or external account was used for the Phase 2 proof below.

Phase 2.1 adds a separate explicit Atlas development mode, documented in [the Atlas seeding report](backend-phase2.1-atlas-seeding.md). It reads only the selected `ATLAS_SEED_URI` secret, accepts exactly `portfolio_cms_dev`, prints a masked target and read-only preview, and requires `--apply --confirm-db portfolio_cms_dev` for writes. It never falls back to or changes the application's `MONGODB_URI`. Existing local commands and every insert-only/publication safeguard remain in place. No real Atlas apply was executed as part of that implementation.

Existing records are skipped, including edited, unpublished, or archived records. No `$set` update, truncation, hard delete, `syncIndexes`, or collection drop exists in the migration. A concurrent identity insertion is handled through the unique index and skipped after refetching. An unexpected write failure can leave earlier inserts from the same run in place; there is no cross-collection transaction. Rerunning safely skips those inserts and continues. Existing-record repair is a separate reviewed administrative action; there is intentionally no seed update mode.

## Actual local proof

`npm run test:smoke -- "C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe"` launches its own MongoDB with a new temporary directory, random loopback port, and explicitly disposable `portfolio_cms_smoke_<process-id>` database. It invokes the real seed CLI for source-only/read-only dry runs, first apply, and repeat apply.

The source-only dry run wrote zero records. The database-aware dry run also created zero collections. First apply inserted **47** records with collection counts **7 / 3 / 30 / 6 / 1**. An internal service then edited a project in this temporary database. Repeat apply inserted **0**, skipped **47**, and preserved the entire edited document including `__v` and timestamps. Real MongoDB rejected duplicate slug, legacy key, and singleton inserts; concurrent edits allowed one winner and rejected the stale write.

After proving all imported content was private, the smoke check used internal approval/publication calls on a temporary project to verify the real public predicate and projection. XORA, hidden content, and unverified testimonials remained inaccessible. This temporary test publication is not performed by the migration or against the owner's database. The runner also rechecks Phase 1 connection loss/recovery/shutdown, then stops its MongoDB processes and removes its own temporary data.

## Future owner approval

Phase 3 must first establish authenticated owner sessions, authorization, and CSRF protection before exposing admin services. The authenticated administrator then edits and verifies source material, resolves every review flag explicitly through `approve(..., { version, resolvedFlags })`, and calls `publish(..., { version })` using the latest version. Endorsements require a separate `verify` decision before approval. XORA needs corrected content and a cleared conflict note; placeholder URLs must be removed or replaced. Editing returns records to draft/pending and revokes testimonial verification. Archived records stay private.

No owner authentication, admin HTTP route, UI, contact submission, deployment, or Phase 3 implementation is included.
