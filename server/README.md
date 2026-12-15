# Portfolio CMS backend — Phases 1–3

An isolated Express 5 / Mongoose / Zod application using JavaScript ES modules. Public content reads, single-owner MongoDB sessions, protected CMS APIs, contact storage and SMTP notifications are implemented. The frontend and portfolio assets are unchanged. See [Phase 3 contracts, setup, commands and verification](../docs/backend-phase3.md).

## Local setup

Use Node.js **24 LTS**, npm, and a reachable MongoDB instance (local or Atlas). The target runtime is recorded in `.nvmrc` and `package.json`; Node 20 is outside this backend's supported range. See the [Node release schedule](https://nodejs.org/en/about/previous-releases).

From the repository root:

```sh
cd server
npm ci
test -f .env || cp .env.example .env
# For a NEW setup only: configure your MongoDB, frontend origin and random SESSION_SECRET.
# Do not overwrite an existing private .env.
npm run dev
```

In PowerShell, use `if (!(Test-Path .env)) { Copy-Item .env.example .env }` in place of the copy line. For an installed local MongoDB service, ensure it is running before starting the backend. An Atlas connection also requires working DNS, network access, and the appropriate database permissions and network allowlist. Never paste credentials into documentation or frontend environment variables.

`npm start` runs without watch mode. Startup loads **only `server/.env`**, using a path relative to the configuration module; it never loads the root frontend `.env`. Existing process environment values take precedence, so production can supply configuration without any `.env` file.

## Environment

| Key | Requirement |
| --- | --- |
| `NODE_ENV` | `development`, `test`, or `production`; default `development` |
| `PORT` | Integer 1–65535; default `3001` |
| `MONGODB_URI` | Required MongoDB connection string; parsed by the MongoDB driver without connecting during validation |
| `CORS_ORIGIN` | Required comma-separated list of exact HTTP(S) origins, without paths, credentials, wildcards, or trailing slashes |
| `LOG_LEVEL` | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, or `silent`; default `info` |

Phase 3 adds the required private `SESSION_SECRET`, optional `SESSION_SECRET_PREVIOUS`, `SESSION_IDLE_MINUTES`, `SESSION_ABSOLUTE_HOURS`, `BCRYPT_COST`, `TRUSTED_PROXIES`, `LOGIN_RATE_LIMIT_MAX`, `CONTACT_RATE_LIMIT_MAX`, `CONTACT_RETENTION_DAYS`, `MAIL_ENABLED`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`, and `CONTACT_NOTIFICATION_TO`. Defaults and validation are in the [Phase 3 environment reference](../docs/backend-phase3.md). SMTP defaults to disabled. No owner is created on startup. The bootstrap CLI accepts only confirmed, credential-free disposable loopback databases; provisioning an owner in Atlas requires a separately authorized operational workflow.

`.env.example` contains safe local placeholders only. `.env` and `.env.*` are ignored except for `.env.example`. No backend key uses the `VITE_` prefix. Unknown operating-system variables are ignored; supported application keys are validated strictly. Invalid configuration exits with status 1 and reports the offending key and its rule, without printing the supplied value or a stack.

## Endpoints

| Method | Path | Behavior |
| --- | --- | --- |
| `GET` | `/api/v1/health` | Always 200 while the request can be served; process liveness only |
| `GET` | `/api/v1/ready` | 200 only while Mongoose is connected and shutdown has not started; otherwise 503 |
| `GET` | `/api/v1/projects` | Published approved projects; optional category, page, and limit |
| `GET` | `/api/v1/projects/:slug` | Published approved project, otherwise 404 |
| `GET` | `/api/v1/experiences` | Published approved experiences |
| `GET` | `/api/v1/skills` | Published approved skills, with optional model metadata preserved |
| `GET` | `/api/v1/testimonials` | Published, approved, verified endorsements only |
| `GET` | `/api/v1/site-settings` | Published approved singleton, otherwise 404 |

Express also supports `HEAD` for these reads. Allowlisted CORS preflights receive 204. Phase 3 adds `/api/v1/admin/auth/{csrf,login,logout,me}`, protected `/api/v1/admin/{projects,experiences,skills,testimonials,site-settings}`, public `POST /api/v1/contact`, and private `/api/v1/admin/messages`. See the [complete endpoint inventory](../docs/backend-phase3.md). Anonymous admin resources require authentication; public content writes remain unavailable. Unknown routes return 404 after applicable authentication checks.

Projects accept `category=professional|independent`, `page=1..1000` (default 1), and `limit=1..50` (default 12). Metadata is `{ page, limit, total, totalPages }`. Ordering is ascending `sortOrder`, then `_id`. Other collection lists use the same ordering with a fixed cap of 200; they accept no query parameters. Unknown, duplicate, nested/injection-shaped, or invalid query fields return 400 with safe validation details. An unavailable content database returns 503 `CONTENT_UNAVAILABLE`.

Public predicates require `published`, `approved`, visible, non-deleted records and an empty review-flag list. Testimonials additionally require `verified`; projects with unresolved content notes are excluded. A missing or nonpublic slug returns the same 404. Public DTOs expose a string `id` and allowlisted content fields, excluding source IDs/keys, moderation data, version keys, legacy CSS and private metadata. Settings also use nested field allowlists.

```sh
curl -i http://localhost:3001/api/v1/health
curl -i http://localhost:3001/api/v1/ready
curl -i "http://localhost:3001/api/v1/projects?category=professional&page=1&limit=12"
curl -i http://localhost:3001/api/v1/projects/innovoraai
curl -i http://localhost:3001/api/v1/experiences
curl -i http://localhost:3001/api/v1/skills
curl -i http://localhost:3001/api/v1/testimonials
curl -i http://localhost:3001/api/v1/site-settings
curl -i -H "Origin: http://localhost:5173" http://localhost:3001/api/v1/health
curl -i http://localhost:3001/api/v1/missing
curl -i -X POST -H "Content-Type: application/json" --data '{' http://localhost:3001/api/v1/missing
```

On Windows PowerShell, use `curl.exe` if `curl` is an alias. The final example deliberately sends malformed JSON and returns 400 before routing; it does not implement a submission endpoint.

Liveness response:

```json
{ "success": true, "data": { "status": "ok" } }
```

Connected readiness response:

```json
{ "success": true, "data": { "status": "ready", "database": "connected" } }
```

Disconnected readiness uses the error contract below with HTTP 503, code `NOT_READY`, message `Database is not ready.`, and `Retry-After: 5`.

```json
{
  "success": false,
  "error": { "code": "NOT_FOUND", "message": "Route not found." },
  "requestId": "<server-generated UUID>"
}
```

Every response has an `X-Request-Id`. Errors repeat the same ID in their JSON body. The server generates a new UUID instead of trusting an inbound ID. No response includes an exception stack or raw driver/parser error, in any environment. Response caching and ETags are disabled.

## Lifecycle and security

- The app factory does not open a database connection or listener. `src/server.js` connects before listening. An initial connection or bind failure cleans up MongoDB and exits 1; there is no successful listening announcement on failure.
- Initial connection/server selection timeouts are 5 seconds, with a 2-second heartbeat and a 45-second socket inactivity timeout. Command buffering is disabled. Schema automatic index creation remains disabled. Phase 3 web startup explicitly creates additive declared content, auth and inbox indexes before listening; index failure stops startup. It never drops or synchronizes indexes. The pool is capped at 10 connections. Starting the web server is now a write-capable operation; do not start it against Atlas during verification without approval.
- After a connection drop, readiness follows Mongoose's observed state, and the driver can reconnect. Detection depends on its heartbeat and network behavior; readiness is not a fresh database ping on every request. Liveness does not query MongoDB.
- `SIGINT` and `SIGTERM` stop accepting HTTP requests, mark readiness false, drain requests, and disconnect MongoDB. Shutdown is idempotent with a 10-second deadline. Uncaught exceptions, unhandled rejections, and HTTP server errors trigger shutdown with a nonzero exit status.
- Helmet supplies security headers. JSON bodies are limited to 16 KiB; JSON primitives and compressed JSON are rejected. Parser failures use the same error contract (400, 413, or 415 as appropriate).
- CORS allows only configured exact origins with credentials. Unlisted origins receive 403. Reads and public contact can omit `Origin`; all admin mutations, including login/logout, require an exact approved `Origin` and a session-bound `X-CSRF-Token`. Host-only HttpOnly SameSite=Lax cookies are Secure in production. CORS is a browser boundary, not authentication.
- General `/api/v1` traffic is limited to 100 requests per client IP per 60 seconds, with standard rate headers and a JSON 429. GET/HEAD liveness and readiness probes are exempt. Counters are in process memory and reset at restart.
- Proxy trust is disabled by default. Set `TRUSTED_PROXIES` to actual proxy IPs/CIDRs only, and prevent direct backend access in production. Do not guess Render networks or enable hop-count/trust-all settings. Login/contact have additional per-IP 15-minute limits. Multiple instances need shared limiter storage. No deployment configuration is included.
- Pino logs lifecycle events and request method, matched route pattern, status, duration, and request ID. Raw URLs, query values, bodies, headers, IPs, driver errors, and exception messages/stacks are omitted. Common credential fields are also redacted defensively. Database failure logs identify the failing stage and configuration checks without printing the URI.

## Content migration and review

```sh
cd server
# Default: source and filesystem checks only; no connection and no writes.
npm run seed:portfolio
# Optional read-only inspection of an explicitly local development database.
npm run seed:portfolio -- --local-uri "mongodb://127.0.0.1:27017/portfolio_cms_dev"
# Insert missing records only. Rerunning skips existing identities.
npm run seed:portfolio -- --apply --local-uri "mongodb://127.0.0.1:27017/portfolio_cms_dev"
```

Source-only and local modes do not read environment connection values. Local mode accepts only credential-free loopback URIs with database names `portfolio_cms_dev`, `portfolio_cms_test`, or `portfolio_cms_smoke`, optionally followed by an underscore suffix. Atlas development mode requires the separate explicit selection below; there is no fallback to the application's `MONGODB_URI`. All modes reject force/update/production overrides and never overwrite imported or edited records. They never drop, truncate, delete, or synchronize indexes. Apply explicitly creates additive declared indexes; dry runs do not create collections or indexes. Source-only dry runs clearly report that existing database records were not inspected.

### Atlas development preview and apply

Keep the existing `MONGODB_URI` unchanged. Privately add a separate **`ATLAS_SEED_URI`** in ignored `server/.env`, or inject that variable from a secret manager. It must be a full Atlas SRV connection string explicitly naming **`portfolio_cms_dev`**. The CLI never rewrites a database name or derives this value from `MONGODB_URI`.

Private configuration format (placeholders only; never put real credentials in `.env.example` or command arguments):

```dotenv
ATLAS_SEED_URI=mongodb+srv://<DEV_USER>:<ENCODED_PASSWORD>@<CLUSTER>.mongodb.net/portfolio_cms_dev?retryWrites=true&w=majority&authSource=admin
```

Use a database user scoped to the development database. A process-injected `ATLAS_SEED_URI` takes precedence over the private file; an empty injected value fails instead of falling back. No variable is added to `process.env` by the seed file loader. Passwords must be URI-encoded. `authSource=admin` selects the authentication database, not the content write database.

From `server/` with Node 24 selected:

```sh
# Read-only Atlas preview; default behavior has no writes or index creation.
npm run seed:portfolio -- --atlas-dev --seed-env ATLAS_SEED_URI

# DOCUMENTATION ONLY: execute separately only after reviewing that preview.
npm run seed:portfolio -- --atlas-dev --seed-env ATLAS_SEED_URI --apply --confirm-db portfolio_cms_dev
```

Both commands print `SEED_TARGET` with a masked hostname and exact database before connecting. A connected read-only preflight reports current counts, proposed inserts, skipped source identities, source validation, asset/review warnings, conflicts, and per-collection changes. Before a confirmed apply, `SEED_PREVIEW` is fully written to stderr; the final JSON report goes to stdout. Use `npm run --silent seed:portfolio -- ...` to omit npm's header when capturing JSON. The preflight receives only read methods. Apply repeats conflict checks on the same connection and inserts missing identities only. A conflict stops apply before index/data writes. No imported record is automatically published or verified.

Only `mongodb+srv` hosts under `.mongodb.net` and the exact database `portfolio_cms_dev` are accepted. The actual connected database name must match before any seed reads/writes. There is no production override. URI options are allowlisted: `retryWrites`, `w`, `appName`, `authSource`, `authMechanism`, `tls`, `ssl`, and `readPreference`. If present, TLS/SSL must be true, read preference must be primary, and write concern must be majority. Options cannot redirect the database, weaken certificate verification, repeat under different casing, or use semicolon separators. Invalid configuration and driver failures use sanitized errors; the seed URI is never printed.

On this checkout, an isolated Node 24 executable is also available for PowerShell when the system Node is older:

```powershell
& .\.local-tools\runtime\node_modules\node\bin\node.exe scripts/seed-portfolio.js --atlas-dev --seed-env ATLAS_SEED_URI
```

No real Atlas apply was executed during Phase 2.1. See [the Atlas seeding report](../docs/backend-phase2.1-atlas-seeding.md) for actual tests and remaining configuration requirements.

The current source produces **47 draft/pending records**: 7 projects, 3 experiences, 30 skills, 6 unverified testimonials, and 1 settings singleton. Consequently public content lists initially return empty arrays, and settings/slug lookups return 404. Seeding does not change the static frontend. The known source warnings and exact mappings are in [the migration review](../docs/content-migration-review.md).

Models are registered on Phase 1's own Mongoose connection. All schemas disable automatic collection/index creation so seed previews stay read-only. Confirmed seed apply creates additive indexes as before. Separately, Phase 3 web startup explicitly ensures declared indexes before accepting authenticated writes; this does not change seed behavior.

`createAdminContentService(kind, repository)` provides internal create/update/approve/publish/unpublish/archive functions, per-record reorder for ordered collections, and testimonial verification. Every modification requires the current `__v` via `{ version }`; updates use a validated complete replacement and an atomic version predicate. Duplicate slugs, identities, singleton keys, and active showcase slots produce conflicts. Archive is soft deletion. Editing resets publication and review; editing a testimonial also resets verification. Source metadata and legacy styling cannot be supplied through admin inputs.

Phase 3 mounts admin controllers behind owner authorization and CSRF protection. The owner must correct flagged content, verify endorsements, explicitly resolve review flags when approving, and then publish using the current version. XORA cannot be approved while its conflict note or placeholder URL remains. Source counter/social warnings require manual review. Importing or editing never automatically approves or publishes content.

The current showcase requires exactly three approved/published, visible professional items with distinct primary/secondary/tertiary slots before future frontend integration, or an explicitly designed fallback. The seed preserves those three mappings but leaves them drafts.

## Validation

```sh
cd server
npm ci
npm test
npm run lint
cd ..
npm run build
git diff --exit-code -- src public index.html vite.config.js package.json package-lock.json eslint.config.js
```

Tests use Node's built-in runner and Supertest. Phase 3 integration tests require an installed `mongod` executable (Windows default: `C:/Program Files/MongoDB/Server/7.0/bin/mongod.exe`; otherwise `mongod` on PATH or set `MONGOD_PATH`). They start their own loopback-only MongoDB with a fresh temporary directory and unique `portfolio_cms_test_*` databases, and fail rather than skip if MongoDB is unavailable. They never load private environment files or accept an external database URI. No cloud account, email credentials or outbound email is used. Dependency installation requires registry access or a populated npm cache.

An additional opt-in check requires a locally installed `mongod` executable:

```sh
cd server
npm run test:smoke
# Or pass the full executable path:
npm run test:smoke -- "C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe"
```

This script starts its own loopback-only MongoDB on a temporary port with a new temporary data directory. It executes the seed CLI's source-only and database-aware dry runs, applies and reapplies the migration, checks edited values/versions/timestamps are retained, and verifies real unique indexes, concurrent edits, and public filtering/projections. Imported records and a temporary publication test exist only inside this disposable database. It also verifies startup, connection loss, recovery, shutdown, and failed startup while MongoDB is unavailable, then stops its own process and removes only that temporary directory. It never connects to your existing database. OS-level delivery of SIGINT/SIGTERM is not exercised; shutdown is invoked through the same lifecycle function used by those handlers.

The backend ESLint configuration and dependencies live only here. Run its lint command from `server/`; the existing root ESLint configuration remains untouched. For current execution results, limitations and the exact file manifest, see [the Phase 3 report](../docs/backend-phase3.md). Phase 1/2 reports are historical. See [the roadmap](../docs/backend-roadmap.md) for work that requires separate approval.
