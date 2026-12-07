# Phase 1 — Backend foundation

Implementation date: 2026-11-21. Scope follows [the approved architecture](portfolio-cms-architecture.md) and [the Phase 1 instructions](codex-phase1-prompt.md). These source documents were read and left unchanged.

## Verified baseline

The checkout contains a React 19 / Vite 7 frontend using Tailwind, React Three Fiber/Drei, Three.js, GSAP, and EmailJS. Root scripts are `dev`, `build`, `lint`, and `preview`; there was no backend package or automated test suite. Root ESLint uses browser globals. No repository `AGENTS.md` or Node version file was found at inspection.

`src/App.jsx` mounts the existing sections without a router. `src/constants/index.js` contains three professional projects, four active independent-project objects including one hidden project, skills with model/image/text configurations, and static testimonials and settings. `ShowcaseSection.jsx` assigns fixed positions to three professional items. `Contact.jsx` calls EmailJS directly. Three.js components reference existing GLB files under `public/models`. These dependencies and the content review flags are reasons to defer frontend edits and migration until their approved phases.

The host initially supplied Node v20.19.4 and npm 10.8.2. Backend validation uses an isolated Node v24.22.3 runtime under ignored `server/.local-tools/`; no system runtime was replaced. The backend declares Node 24 and has its own lockfile, lint configuration, and dependency tree. Frontend package files and configuration remain unchanged.

## Implementation and rationale

- `createApp` builds middleware/routes without connecting or listening. Explicit configuration, logger, and readiness dependencies make handlers testable without external services. Missing readiness defaults to false.
- `createDatabase` owns an isolated Mongoose instance and its connection events. Startup connects before listening; failure is visible and exits nonzero. Connection state is checked on every readiness request, so a detected drop produces 503 while liveness stays 200. Reconnection is handled by the driver.
- `startServer` owns HTTP timeouts and an idempotent, bounded shutdown. The executable entry point registers SIGINT/SIGTERM and fatal-process handlers. Tests import the factory without starting a process listener.
- Zod validates a projection of supported environment keys. MongoDB's driver parses connection strings without connecting during validation. Dotenv resolves only `server/.env`; process values win. Errors report validation rules without printing supplied values.
- Request IDs are generated UUIDs, with a response header and matching error-envelope field. One 404 middleware and one centralized handler produce the architecture's JSON contract. Unexpected errors are generic in all environments.
- Pino uses selected metadata instead of raw request/error serialization. This reduces credential leakage and personal-data retention; investigation relies on event codes and request IDs rather than exception messages or stack dumps.

No content schema, migration, seed, authentication, session, CMS CRUD, admin console, contact handler, frontend integration, or deployment has been added. There is no public signup or anonymous admin endpoint.

## Configuration and API contract

| Key | Rule |
| --- | --- |
| `NODE_ENV` | development/test/production, default development |
| `PORT` | Integer 1–65535, default 3001 |
| `MONGODB_URI` | Required valid MongoDB connection URI; no committed credentials |
| `CORS_ORIGIN` | Required comma-separated exact HTTP(S) origins, without wildcard, credentials, path, or trailing slash |
| `LOG_LEVEL` | Standard Pino levels or silent, default info |

See [server/README.md](../server/README.md) for installation, environment precedence, startup, response examples, and curl requests.

| Endpoint | Contract |
| --- | --- |
| `GET /api/v1/health` | 200, `{ "success": true, "data": { "status": "ok" } }`; no DB assertion |
| `GET /api/v1/ready` | 200, `{ "success": true, "data": { "status": "ready", "database": "connected" } }` when connected and not shutting down |
| Disconnected readiness | 503 error envelope, code `NOT_READY`, message `Database is not ready.`, request ID, `Retry-After: 5` |
| Unknown route | 404 error envelope, code `NOT_FOUND` |
| Malformed/primitive JSON | 400 error envelope, code `INVALID_JSON` |
| Oversized JSON | 413 error envelope, code `PAYLOAD_TOO_LARGE` |
| Unsupported encoding/charset | 415 error envelope |
| Unlisted origin | 403 error envelope, code `ORIGIN_NOT_ALLOWED` |
| Rate limit exceeded | 429 error envelope, code `RATE_LIMITED`, rate and retry headers |
| Unexpected exception | 500 error envelope, code `INTERNAL_ERROR`; no raw message or stack |

HEAD is supported for health/readiness. CORS preflights from allowed origins receive 204. These are infrastructure behaviors, not additional business APIs.

## Security decisions and operating limits

Helmet headers, disabled Express identification, no-store responses, a 16 KiB strict JSON limit, disabled compressed request bodies, exact CORS origins, and an in-memory general API limiter are active. The limiter permits 100 requests per IP per 60 seconds; GET/HEAD health/readiness probes are exempt. CORS credentials and proxy trust are disabled.

MongoDB server selection and TCP connection timeouts are 5 seconds, heartbeat 2 seconds, socket timeout 45 seconds, and maximum pool size 10. Mongoose command buffering is disabled, as is production automatic indexing. HTTP request/header/keepalive timeouts are 30/10/5 seconds. Graceful shutdown allows 10 seconds, then forces HTTP closure and a failing process exit if cleanup cannot finish.

Readiness represents the driver's observed connection state, not a fresh ping or a guarantee of every future operation succeeding. Detection of network failure is subject to heartbeat/network timing. The limiter is per process and resets on restart; production proxy trust and any shared store remain deployment work. Safe logs deliberately omit raw driver messages and exception stacks, trading some diagnostic detail for secret protection. No backend `.env` or actual service credentials are committed.

## Execution record

The final automated run executed **33 tests: 33 passed, 0 failed, 0 skipped** using Node v24.22.3. Coverage includes both operational endpoints, connection loss/recovery, default unready behavior, HEAD probes, 404s for future routes, malformed/primitive/oversized/compressed JSON, safe unexpected errors in production and development, environment/URI validation, CLI invalid-configuration exit, CORS, request IDs, headers, rate limiting, log redaction, database timeouts/state, startup failure, and idempotent shutdown.

The separate local smoke check started a real, isolated MongoDB process using the installed MongoDB 7.0 executable. It observed health 200 and connected readiness 200, forcibly stopped its own MongoDB, observed readiness 503 with liveness still 200, restarted MongoDB and observed readiness recover to 200, shut down HTTP and the database connection, and verified that startup against the stopped database rejects with safe failure logs. Its temporary database directory was removed and its MongoDB processes stopped. It created no portfolio records. This checks the actual lifecycle factory; OS-level signal delivery is not tested.

Backend npm commands were invoked explicitly through the isolated runtime, because the host's PowerShell npm wrapper selects the system Node 20 executable. The following prefix was used from `server/`:

```powershell
$env:PATH = (Resolve-Path -LiteralPath .local-tools/runtime/node_modules/node/bin).Path + [IO.Path]::PathSeparator + $env:PATH
& .\.local-tools\runtime\node_modules\node\bin\node.exe 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' test
```

The table lists the actual npm subcommands passed through that prefix, except for root commands, which used the existing host runtime. The npm cache path used for installs was `D:\porflio\3d-portfolio\server\.local-tools\npm-cache`.

| Location / command | Actual result |
| --- | --- |
| `server`: `npm install --prefix .local-tools/runtime --no-save --package-lock=false --offline=false --cache D:\porflio\3d-portfolio\server\.local-tools\npm-cache --no-audit --no-fund node@24` | Exit 0; isolated Node v24.22.3 downloaded; no system install changed |
| `server`: `npm install --offline=false --cache D:\porflio\3d-portfolio\server\.local-tools\npm-cache --no-audit --no-fund express@5 mongoose@9 zod@4 helmet@8 cors@2 express-rate-limit@8 pino@10 dotenv@17` | Exit 0; runtime dependencies and backend lockfile created. This initial install used host Node 20 and warned about the backend's declared Node 24 engine. Backend checks used Node 24. |
| `server`: `npm install --save-dev --offline=false --cache D:\porflio\3d-portfolio\server\.local-tools\npm-cache --no-audit --no-fund supertest@7 eslint@9 @eslint/js@9 globals@16` | Exit 0; ESLint 9 emitted an unsupported-version warning and was replaced before final acceptance |
| `server`: `npm install --save-dev --offline=false --cache D:\porflio\3d-portfolio\server\.local-tools\npm-cache --no-audit --no-fund eslint@10 @eslint/js@10 globals@17` | Exit 0; final backend linter uses ESLint 10 |
| `server`: `npm ci --offline --cache D:\porflio\3d-portfolio\server\.local-tools\npm-cache --no-audit --no-fund` | Exit 0; clean install from final dependency lockfile, 200 packages |
| `server`: `npm test` | Final exit 0; 33 passed, 0 failed/skipped, runner duration 1158.6494 ms |
| `server`: `npm run lint` | Final exit 0; backend, tests, and smoke script pass |
| `server`: `npm run test:smoke -- 'C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe'` | Exit 0; real local MongoDB startup, loss, recovery, cleanup, and unavailable-database failure checks passed |
| `server`: `npm ls --depth=0` | Exit 0; expected runtime/development dependencies installed |
| root: `npm run build` | Final exit 0; Vite 7.1.9 built 690 modules. Existing frontend bundle triggers the >500 kB chunk warning. |
| root: `npm run lint` | Final exit 1 solely for the unchanged `src/components/NavBar.jsx:9`: unused `isScrolled`. No backend lint errors remain. |
| root: `git diff --exit-code -- src public index.html vite.config.js package.json package-lock.json eslint.config.js` | Exit 0; protected frontend files, assets, and root tooling unchanged |
| root: `git diff --check` | Exit 0; no tracked-file whitespace errors |
| root: `git check-ignore server/.env server/.env.production server/.env.example server/.local-tools/runtime/node_modules/node/bin/node.exe` | Secret env paths and downloaded tooling are ignored; `.env.example` is not ignored |

Initial npm registry metadata lookups were blocked by the sandbox's cache-only mode (`ENOTCACHED`). Downloads succeeded with execution approval and explicit online mode. Initial sandboxed `npm test` and root `npm run build` attempts failed with `spawn EPERM`; both were rerun with the needed process permission and passed. The first completed test run passed 32 tests; tightening MongoDB URI parsing added the 33rd test. Root lint initially also found Node `process` globals in the new backend files; explicit `node:process` imports fixed those within `server/` without changing root configuration.

## Files added

Exactly 31 project files were added by this implementation:

```text
docs/backend-phase1.md
docs/backend-roadmap.md
server/.env.example
server/.gitignore
server/.nvmrc
server/README.md
server/eslint.config.js
server/package-lock.json
server/package.json
server/scripts/smoke-local.js
server/src/app.js
server/src/config/db.js
server/src/config/env.js
server/src/config/logger.js
server/src/middleware/errorHandler.js
server/src/middleware/notFound.js
server/src/middleware/requestId.js
server/src/middleware/requestLogger.js
server/src/middleware/security.js
server/src/routes/health.routes.js
server/src/routes/index.js
server/src/server.js
server/src/utils/ApiError.js
server/tests/db.test.js
server/tests/env.test.js
server/tests/errors.test.js
server/tests/health.test.js
server/tests/logging.test.js
server/tests/security.test.js
server/tests/server.test.js
server/tests/support/fixtures.js
```

There are no modifications to existing tracked project files. The two user-supplied source documents were already untracked at the start of implementation and remain unchanged. Generated `dist/` output, `server/node_modules/`, and local validation tooling/cache under `server/.local-tools/` are ignored, not project source changes. No commit or deployment was performed.

## Limitations and Phase 2 gate

Phase 1 is ready for Phase 2 approval: the offline tests, backend lint, clean lockfile install, real local MongoDB smoke check, and frontend build passed. The root lint issue is pre-existing frontend work and has been left untouched under the Phase 1 boundary. It does not prevent backend groundwork.

An ordinary shell still uses the host's Node 20 until Node 24 is selected or installed. A persistent backend needs the owner's private MongoDB configuration and an appropriate frontend origin; no actual `.env` file was created. Atlas/TLS/network policy, production reverse proxy/distributed limiting, deployment, and OS signal delivery remain unverified here. There is no claim of a dependency-vulnerability audit or production deployment acceptance.

Phases 2–7 are not implemented. Stop here until the owner approves Phase 2; see [the ordered roadmap](backend-roadmap.md).
