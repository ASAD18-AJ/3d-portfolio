# Phase 2.1 — Safe Atlas development seeding

Implemented and tested on **2026-11-22**. This extends the existing Phase 2 migration with an explicit Atlas development connection selection, read-only preview, and exact database confirmation. The application's existing MongoDB URI and both private environment files are unchanged. No real Atlas apply, production write, frontend change, Phase 3, or Phase 4 work was performed.

## Exact configuration

| Purpose | Configuration |
| --- | --- |
| Normal backend | Existing `MONGODB_URI` in `server/.env`; unchanged, still selects `portfolio_cms` |
| Atlas development seed | Separate **`ATLAS_SEED_URI`**, explicitly selected with `--atlas-dev --seed-env ATLAS_SEED_URI` |
| Permitted Atlas content database | Exactly **`portfolio_cms_dev`**; required literally in the URI path and checked against the connected database name |
| Secret sources | Process-injected `ATLAS_SEED_URI`, otherwise that key in ignored `server/.env` |
| Default seed command | Source-only dry run; no database connection |

No seed URI is derived from `MONGODB_URI`, and no database path is rewritten. Selecting `MONGODB_URI` as a seed variable is rejected. The private environment file is parsed without setting or changing `process.env`; an explicitly injected but empty seed variable fails instead of falling back. Neither normal app startup nor source-only/local seeding uses the Atlas seed variable automatically.

To configure later, add the separate key privately to ignored `server/.env`, leaving the current `MONGODB_URI` line intact, or inject it through a secret manager. Format only, with placeholders:

```dotenv
ATLAS_SEED_URI=mongodb+srv://<DEV_USER>:<ENCODED_PASSWORD>@<CLUSTER>.mongodb.net/portfolio_cms_dev?retryWrites=true&w=majority&authSource=admin
```

Replace placeholders privately and URI-encode the password. Do not put credentials in command arguments, `.env.example`, committed files, chat, or output reports. The example file contains an empty optional seed key only. `authSource` specifies authentication, while `portfolio_cms_dev` is the data target; these are separate settings in the [MongoDB driver's connection options](https://www.mongodb.com/docs/drivers/node/current/connect/connection-options/).

A dedicated database user scoped to `portfolio_cms_dev` provides a second boundary. Read access is sufficient for preview; apply additionally needs development insert and index-creation permissions. This task does not create or change Atlas users, access lists, credentials, databases, or deployment settings.

At completion, `ATLAS_SEED_URI` was **not configured** in either the private file or current process environment. No URI was copied into it. Actual Atlas counts, authentication, network access and connectivity therefore remain unverified.

## Supported commands

From the repository root, with Node 24 selected:

```sh
cd server

# Source/asset inspection only: zero connections and zero writes.
npm run seed:portfolio

# Atlas development read-only preview: connects but does not create indexes/data.
npm run seed:portfolio -- --atlas-dev --seed-env ATLAS_SEED_URI
```

The following apply command is **documentation only**. It was not executed against Atlas:

```sh
npm run seed:portfolio -- --atlas-dev --seed-env ATLAS_SEED_URI --apply --confirm-db portfolio_cms_dev
```

The confirmation is case-sensitive and must match exactly. Missing confirmation, `portfolio_cms`, production names, extra suffixes, unknown/force/update flags, mixed local/Atlas options, or using a URI as `--seed-env` fail before connecting. Confirmation without `--apply` is also rejected to avoid ambiguity. The CLI does not accept a credential-bearing URI argument.

This Windows checkout still has an older system Node, so the existing isolated Node 24 runtime can run the same preview directly from `server/`:

```powershell
& .\.local-tools\runtime\node_modules\node\bin\node.exe scripts/seed-portfolio.js --atlas-dev --seed-env ATLAS_SEED_URI
```

Its documented apply equivalent is the same executable/script followed by `--atlas-dev --seed-env ATLAS_SEED_URI --apply --confirm-db portfolio_cms_dev`. No credential value is an argument.

Existing local commands remain supported unchanged:

```sh
npm run seed:portfolio -- --local-uri "mongodb://127.0.0.1:27017/portfolio_cms_dev"
npm run seed:portfolio -- --apply --local-uri "mongodb://127.0.0.1:27017/portfolio_cms_dev"
npm run test:smoke -- "C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe"
```

Local mode continues to require credential-free loopback URIs and the existing disposable development/test/smoke database naming rules. Atlas connection secrets are ignored in local mode.

## Preview and apply behavior

The CLI writes `SEED_TARGET` to stderr before connecting. Its only connection-identifying fields are the masked hostname, exact database, selected mode, and the public environment-variable name. An illustrative Atlas target is:

```json
{
  "mode": "atlas-dev",
  "seedVariable": "ATLAS_SEED_URI",
  "maskedHostname": "cl***.***.mongodb.net",
  "database": "portfolio_cms_dev"
}
```

This is a format example, not a claim that a real Atlas seed connection was configured during implementation. Usernames, passwords, full hostnames, URI options, and full connection strings are never printed.

After connecting, the runtime checks that the actual connection database matches the validated target **before any seed reads or writes**. The preflight then receives a frozen repository facade exposing only `count` and `findOne`. All content schemas already disable automatic collection/index creation, so this inspection has no index/data writes even with a write-capable development account.

The preview reports current collection counts, proposed inserts, existing identities to skip, source-validation status and counts, review/asset warnings, conflicts, and intended collection totals. Per-collection changes explicitly report zero updates, deletes and truncations. It also reports that additive index creation occurs only during apply. Full per-record identities/actions are in the JSON report. Source-only output clearly marks existing database counts as unknown.

For confirmed apply, the safe `SEED_PREVIEW` summary is fully written to stderr before any index creation or insertion. Both the default programmatic entry point and the CLI await this output; a failed preview/output stops writes. It rechecks identities/conflicts through the existing migration on the same validated connection, then creates only declared indexes and inserts only missing identities. The final report goes to stdout. Use `npm run --silent seed:portfolio -- ...` when capturing stdout as JSON, so npm's own script header is omitted. It does not automatically invoke apply after a preview.

## Target and secret safeguards

- Atlas mode accepts only `mongodb+srv` hosts under `.mongodb.net` and the exact database `portfolio_cms_dev`. `portfolio_cms`, production targets, missing database names, encoded/ambiguous paths and alternate database options are rejected. There is no production override.
- Allowed URI option names are `retryWrites`, `w`, `appName`, `authSource`, `authMechanism`, `tls`, `ssl`, and `readPreference`. When specified, TLS/SSL must be true, `w` must be majority, and read preference must be primary. Unknown options, case-insensitive duplicate names and semicolon separators are rejected. Native driver parsing independently verifies the effective database, TLS and read preference. The conservative option policy prevents database redirects and certificate-verification bypasses, consistent with [MongoDB's URI option semantics](https://www.mongodb.com/docs/manual/reference/connection-string-options/).
- The secret loader reads only the fixed selected seed variable and does not change application environment values. Invalid arguments and malformed URI errors never echo supplied values.
- Initialization, connection, query, and cleanup failures produce sanitized errors. A primary failure is preserved if cleanup also fails. The connection is closed after preview or apply, including error paths.
- Own logs contain no raw seed URI or driver error. Pino also redacts `ATLAS_SEED_URI` defensively alongside `MONGODB_URI`.
- The original insert-only logic, stable identities, unique indexes, skipped manual/archived records, versions and timestamps are preserved. There is no upsert update, overwrite, delete, truncate, index synchronization, automatic publication or endorsement verification. Every new imported record remains draft/pending; every imported testimonial remains unverified. Existing owner decisions are not rewritten.

Database naming cannot establish whether a whole Atlas cluster is used for production elsewhere. The enforced data target is only `portfolio_cms_dev`; use credentials limited to that database. The code never selects or modifies the application's `portfolio_cms` database.

## Actual validation results

Backend validation used Node **v24.22.3** and npm **10.8.2**. No dependency, package manifest or lockfile change was needed. Commands shown as npm subcommands were invoked from `server/` using the existing isolated runtime:

```powershell
$env:PATH = (Resolve-Path -LiteralPath .local-tools/runtime/node_modules/node/bin).Path + [IO.Path]::PathSeparator + $env:PATH
& .\.local-tools\runtime\node_modules\node\bin\node.exe 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' test
```

| Command/check | Actual result |
| --- | --- |
| `npm test` | Final exit 0; **107 passed, 0 failed, 0 skipped**, runner duration 1733.5846 ms. This includes the existing 84 cases and 23 new Atlas cases. |
| `npm run lint` from `server/` | Exit 0. An initial unsafe-finally lint finding was corrected by retaining a sanitized failure and throwing after cleanup; no rule was disabled. |
| `npm run test:smoke -- 'C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe'` | Exit 0. Real isolated local MongoDB: 47 inserted, 0 inserted/47 skipped on rerun, edits/versions/timestamps preserved, dry-run created 0 collections; indexes/concurrency/public filtering and Phase 1 lifecycle checks passed. Temporary processes/data were cleaned up. |
| `node scripts/seed-portfolio.js` using isolated Node 24 | Exit 0; source-only dry run: 47 records, 17 warnings, 0 conflicts, 0 writes. |
| `node scripts/seed-portfolio.js --atlas-dev --seed-env ATLAS_SEED_URI` using isolated Node 24 | Exit 1 with `SEED_ENV_REQUIRED`, as expected because the dedicated variable is unset. No connection or database operation occurred. |
| Root `npm run lint` | Exit 1 only for the existing unused `isScrolled` in `src/components/NavBar.jsx:9`. No new root lint finding. |
| SHA-256 baseline comparison | All 121 protected frontend/asset/root-tooling files plus both private `.env` files unchanged: **123 protected files, 0 changes**. |
| `git diff --exit-code -- src public index.html vite.config.js package.json package-lock.json eslint.config.js` | Exit 0. |
| `git diff --check` | Exit 0 for tracked files. |
| `git check-ignore .env server/.env` | Both private environment files ignored. |

The Atlas tests use synthetic URIs and injected mock connections/storage. They exercise target/option rejection, explicit secret selection, private-file/process precedence, missing configuration, exact confirmation, masked output, preview counts and zero writes, duplicates, manual-edit preservation, publication defaults, connection/initialization/cleanup failures, actual-database mismatch, output-before-write ordering, and a real CLI missing-variable exit. Mock apply tests do not contact Atlas. The separate integration runner applies only to its own disposable local MongoDB.

No real Atlas apply was executed. An actual connected Atlas preview was not possible without the separately configured seed secret. Atlas credentials, permissions, DNS/network access and real development counts remain unverified. Frontend build was not rerun for this seed-only change; protected files were verified unchanged. No production database was contacted or modified by these checks.

## Files added and modified

Added:

```text
docs/backend-phase2.1-atlas-seeding.md
server/src/config/seed.js
server/tests/atlas-seeding.test.js
```

Modified:

```text
docs/backend-roadmap.md
docs/content-migration-review.md
server/.env.example
server/README.md
server/scripts/seed-portfolio.js
server/src/config/logger.js
server/src/migration/migrate.js
server/tests/logging.test.js
```

Both existing private environment files, the normal configuration loader/database connector, frontend/3D source and assets, package manifests and lockfiles remain unchanged. The example adds only an empty optional secret key and comments. No real secret was written into an example or command argument. No commit or deployment was performed. Ignored validation artifacts are under `server/.local-tools/phase21-*`.

## Remaining warnings and stop point

The same 17 source warnings remain: one missing asset path (`/images/hairAnalysis.png`), three placeholder links, XORA's content conflict, six unconfirmed endorsements, two counter claims, and four generic social homepage links. The migration preserves and flags them; owner review remains necessary. The inherited frontend lint error remains outside scope.

The URI policy intentionally supports a narrow Atlas SRV configuration; unsupported connection options fail rather than being silently accepted. Collection counts are point-in-time reads, not a transaction snapshot. Migration is not a cross-collection transaction: earlier safe inserts may remain if a later write fails, and reruns skip those identities. No force/update/production seeding mode exists.

Phase 2.1 implementation and local/mock verification are complete. Configure `ATLAS_SEED_URI` privately before running a real read-only Atlas preview. Any future Atlas apply must be an independently chosen, confirmed command; it was prohibited during this task and was not executed. Phase 3 and Phase 4 have not started.
