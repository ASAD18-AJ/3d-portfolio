# Phase 3 backend completion report

Date: 2026-11-27. Scope: secure owner authentication, protected CMS APIs and contact management. Phase 4 has not started. No React, Three.js, GSAP, image or private environment file was changed.

## Architecture and decisions

The existing Express 5 app factory, isolated Mongoose connection, Zod schemas, safe error envelopes and Phase 2 content services remain the foundation. New `auth` and `messages` modules use that same connection. There is no registration route, default owner, startup password, JWT or process-memory session fallback.

The owner lives in `admins` with the fixed primary key `owner`, an active flag and an `authVersion`. Passwords use bcrypt with a minimum production/development cost of 12 (maximum 14); cost 4 is accepted only in test configuration. Bootstrap passwords require at least 15 characters and at most 72 UTF-8 bytes, avoiding bcrypt's silent truncation. Password hashes are excluded from default Mongoose queries and all API profiles.

Express-session generates 32 random bytes per opaque session identifier and signs the cookie. The custom Mongo store saves only a SHA-256 digest as the session record key, plus private session JSON and expiry. It uses the application's connection, never MemoryStore or a second implicit database. Successful login regenerates both session ID and CSRF token; logout destroys the record. Every protected request checks the active singleton owner and its current `authVersion`, so password rotation revokes existing authorization. Database/session errors fail closed. Sessions survive app recreation; tests also verify staged signing-secret rotation.

Idle expiry defaults to 30 minutes and absolute lifetime to 8 hours. Store expiry is capped by both; reads explicitly reject expired records before MongoDB's asynchronous TTL cleanup. Cookies roll with activity, but cannot extend server-side absolute authorization. A TTL index cleans up session records.

The cookie is host-only (no Domain), HttpOnly, SameSite=Lax, and scoped to `/api/v1/admin`. Local HTTP uses `portfolio.sid`; production uses `__Secure-portfolio.sid` and Secure. Production cookies require HTTPS as observed through the socket or an explicitly trusted proxy. Arbitrary forwarded headers are not trusted by default.

CSRF uses a synchronizer token bound to the Mongo session. Login and every authenticated mutation, including logout and notification retry, require an approved exact `Origin` and `X-CSRF-Token`. A token from another session or the pre-login session is invalid. Credentialed CORS is enabled only for configured exact origins. Public contact intentionally has no session requirement; strict input validation, a honeypot and per-IP limits apply.

Important decisions relative to older reports:

- Previously unavailable admin routes are now protected routes. Legacy assertions expecting 404 were changed to the appropriate 401/403; anonymous public content writes still return 404.
- Credentialless CORS assertions were updated to the approved exact-origin credentialed contract. All 107 baseline test cases remain, with these contract/fixture changes.
- Schema `autoIndex`/`autoCreate` remain disabled. The **web server**, after connecting and before listening, explicitly creates additive declared content/auth/message indexes. Failure prevents listening. This enforces uniqueness and TTL prerequisites before writes; it never calls `syncIndexes` or drops indexes. Starting the web server is therefore write-capable. It was not started against Atlas.
- The standalone Phase 2/2.1 seed CLI, target guards, migration source and insert-only service are unchanged. Shared `parseEnv` remains usable without session secrets for seed-only tooling; the web-specific validator requires them. Smoke assertions now compare collection catalogs before/after seed preview because web startup provisions indexes first.
- The owner CLI deliberately supports **confirmed disposable local databases only** in this phase. Atlas/application-database owner provisioning is an explicit operational limitation requiring a separately authorized extension/workflow. There is no remote-write override.

References for library behavior: [Express sessions](https://expressjs.com/en/resources/middleware/session/), [Express proxy trust](https://expressjs.com/en/guide/behind-proxies/), [bcryptjs byte limit](https://github.com/dcodeIO/bcrypt.js), [Nodemailer SMTP](https://nodemailer.com/smtp).

## Endpoints

All paths below have the `/api/v1` prefix. Successful envelopes use `{ success: true, data }`, with `meta` for lists. Errors retain `{ success: false, error: { code, message, details? }, requestId }`. Unsupported paths/methods remain unavailable after applicable guards. Express supplies HEAD for GET routes and approved CORS preflights return 204.

| Method | Path | Access and result |
| --- | --- | --- |
| GET | `/health` | Existing public liveness, 200 |
| GET | `/ready` | Existing public database readiness, 200/503 |
| GET | `/projects` | Existing filtered/paginated public list |
| GET | `/projects/:slug` | Existing public detail, 200/404 |
| GET | `/experiences`, `/skills`, `/testimonials`, `/site-settings` | Existing six public content reads in total; publication filters unchanged |
| GET | `/admin/auth/csrf` | Public session initialization; `{ csrfToken }`, 200 |
| POST | `/admin/auth/login` | CSRF + Origin + rate limit; strict `{ email, password }`, 200 with sanitized `owner` |
| GET | `/admin/auth/me` | Owner; `{ id, email, role }`, 200 or 401 |
| POST | `/admin/auth/logout` | Owner + CSRF + Origin; destroys session and clears cookie, 200 |
| POST | `/contact` | Public, rate limited; durable acceptance or honeypot discard, 202 |
| GET | `/admin/messages` | Owner; filtered paginated inbox, 200 |
| GET | `/admin/messages/:id` | Owner; private inquiry, 200/404 |
| PATCH | `/admin/messages/:id` | Owner + CSRF + Origin; status/internal note with version, 200 |
| POST | `/admin/messages/:id/retry-notification` | Owner + CSRF + Origin; empty body, bounded manual retry, 200/409 |

Each of the **four** collection names `projects`, `experiences`, `skills`, `testimonials` has these protected endpoints:

| Method | Path | Body/behavior |
| --- | --- | --- |
| GET | `/admin/<collection>` | Filtered paginated drafts/private records |
| POST | `/admin/<collection>` | Editable content fields directly; creates draft/pending, 201 |
| GET | `/admin/<collection>/:id` | Nonarchived record, 200/404 |
| PATCH | `/admin/<collection>/:id` | `{ version, data: { editable fields } }`, 200 |
| DELETE | `/admin/<collection>/:id` | `{ version }`; soft archive only, 200 |
| POST | `/admin/<collection>/:id/approve` | `{ version, resolvedFlags: [...] }`, 200 |
| POST | `/admin/<collection>/:id/publish` | `{ version }`, 200 |
| POST | `/admin/<collection>/:id/unpublish` | `{ version }`, 200 |
| POST | `/admin/<collection>/:id/reorder` | `{ version, sortOrder }`, 200 |
| POST | `/admin/testimonials/:id/verify` | `{ version }`; explicit owner verification, 200 |

All mutations require the active owner, approved Origin and current session CSRF token. There is no public write bypass. Lists accept `page=1..1000`, `limit=1..50` (default 20), `status`, `reviewStatus`, `hidden=true|false`, `includeArchived=true|false` (default false), `sort=sortOrder|createdAt` and `direction=asc|desc`. Projects also accept `category=professional|independent`. Sorting includes `_id` as a deterministic tie breaker. Unknown/nested/duplicate query keys are rejected.

| Method | Singleton path | Body/behavior |
| --- | --- | --- |
| GET | `/admin/site-settings` | Owner; private singleton, 200/404 |
| PATCH | `/admin/site-settings` | Owner + CSRF + Origin; `{ version, data }`; use `version: null` with full content only when absent |
| POST | `/admin/site-settings/approve` | `{ version, resolvedFlags }` |
| POST | `/admin/site-settings/publish` | `{ version }` |
| POST | `/admin/site-settings/unpublish` | `{ version }` |

The existing service validates the complete merged content, including nested fields, safe URLs, project slots and skill/3D metadata. HTTP experience dates accept ISO date or UTC datetime strings; optional editable fields can be explicitly cleared with null where supported. Settings cannot be deleted or reordered. Admin DTOs intentionally expose moderation/source fields required for review, but only to the owner and only through explicit schema allowlists.

Every existing content modification requires the current integer `version` (the DTO representation of `__v`). Validated replacements use atomic `_id` + version predicates; stale writes return 409 `VERSION_CONFLICT`. Slug/source/singleton/active showcase slot uniqueness conflicts return 409. DELETE is a soft archive with no cascades or collection deletion. Editing/reordering resets draft/pending state; testimonial edits reset verification. Publishing is separate from review and requires approved, visible, nonarchived content without unresolved flags; testimonials must also be verified. XORA's conflict note/placeholder link blocks approval. Imported content is never auto-approved, auto-verified or published. Existing public DTO projections and filters remain intact.

## Contact, delivery and retention

The existing frontend EmailJS form uses name, email and message; it remains unchanged. The API accepts a strict JSON body: `name` (trimmed, 1–120), `email` (normalized valid single address, at most 254), `message` (trimmed, 1–5000), optional single-line `subject` (1–200), optional hidden `website` honeypot (at most 200, default empty). Unknown fields, header injection in single-line fields, NULs and oversized input are rejected with 400. The existing 16 KiB JSON limit also applies. A filled honeypot returns the generic 202 without storage or delivery.

For legitimate requests, `messages` storage succeeds **before** notification. The public body is always `{ "success": true, "data": { "message": "Thank you. Your message has been received." } }` after storage, including email/state-update failure. Storage failure returns sanitized 503 `CONTACT_UNAVAILABLE`; no false success is reported. The public response exposes no record ID, inquiry, notification status, owner address or provider error.

SMTP is opt-in. The abstraction supports implicit TLS or required STARTTLS, bounded connection/greeting/socket timeouts and no debug logging. It sends **plain text only** with a fixed subject/from/to, validated visitor reply-to, no HTML, attachments, file access or URL fetching. Visitor input cannot choose recipients or become headers. Future dashboard rendering must treat stored message and note strings as text, never raw HTML.

Notification states are `pending`, `sending`, `sent`, `failed`, `disabled`; inbox statuses are `new`, `read`, `replied`, `archived`. A 30-second atomic claim prevents simultaneous sends during the lease; expired claims can be manually retried. Attempts are capped at five. Retry is owner-only, CSRF-protected, accepts no recipient/body overrides, and rejects sent/in-progress/expired/exhausted claims. Disabled SMTP retains inquiries with `disabled` status so the owner can retry after configuring delivery. There is no background retry worker or outbound visitor auto-reply. If SMTP accepts a message and the final status write fails, the process crashes, or an unusually slow delivery outlasts its lease, delivery is uncertain: inspect provider logs before retrying to avoid a duplicate. Exactly-once email delivery is not claimed.

Inbox filters are `status`, `notificationStatus`, `page` and `limit` (same bounds as content lists). Ordering is newest first with `_id` tie breaker. PATCH accepts only `{ version, status?, internalNote? }`, at least one change, with optimistic concurrency; notes are at most 4000 characters. Marking an inquiry `replied` records owner workflow status; it does not send email.

Every inquiry receives an immutable-by-API `expiresAt` based on `CONTACT_RETENTION_DAYS` at creation (default 180, configurable 1–730). A TTL index eventually **deletes expired contact inquiries, including archived entries and notes**, while API reads exclude them immediately. Changing retention affects new inquiries only. No early-delete API or automated backup removal is included; before deployment define the owner's erasure/backup policy and an authorized maintenance procedure for earlier removal. No visitor IP or user-agent is stored in the message. Existing CMS content is not subject to this TTL. No TTL index was created on either real Atlas database during this task.

## Environment and deployment

Only the safe example was extended. Private `.env` files remain byte-for-byte unchanged. Runtime loading still reads only `server/.env`, with process environment taking precedence; the root frontend environment is not loaded. The seed-only `ATLAS_SEED_URI` is never an application/session/contact fallback.

| Variable | Validation/default |
| --- | --- |
| `NODE_ENV` | `development`, `test`, `production`; development default |
| `PORT` | 1–65535; 3001 default; set 8000 for the documented local UI/API topology |
| `MONGODB_URI` | Required explicit MongoDB URI; normal application's database, unchanged |
| `CORS_ORIGIN` | Required exact comma-separated HTTP(S) origins; production requires HTTPS |
| `LOG_LEVEL` | Existing Pino level; info default |
| `SESSION_SECRET` | Required web-runtime private random base64url string, 43–256 characters, rejects trivially repeated strings |
| `SESSION_SECRET_PREVIOUS` | Optional comma-separated previous secrets; at most two |
| `SESSION_IDLE_MINUTES` | 1–120; 30 default |
| `SESSION_ABSOLUTE_HOURS` | 1–24; 8 default |
| `BCRYPT_COST` | 4–14; 12 default and minimum outside tests |
| `TRUSTED_PROXIES` | Explicit IPs/CIDRs only; empty/disabled default; no true, hop counts, aliases or /0 |
| `LOGIN_RATE_LIMIT_MAX` | 1–100 per IP per 15 minutes; 5 default |
| `CONTACT_RATE_LIMIT_MAX` | 1–100 per IP per 15 minutes; 5 default |
| `CONTACT_RETENTION_DAYS` | 1–730; 180 default; contact TTL deletion policy |
| `MAIL_ENABLED` | `true`/`false`; false default |
| `SMTP_HOST` | Optional hostname; required when enabled |
| `SMTP_PORT` | 1–65535; 587 default |
| `SMTP_SECURE` | false default requires STARTTLS; true uses implicit TLS, normally port 465 |
| `SMTP_USER`, `SMTP_PASSWORD` | Private credentials; required when enabled |
| `MAIL_FROM` | Single configured sender address; required when enabled |
| `CONTACT_NOTIFICATION_TO` | Single configured owner recipient; required when enabled |
| `ATLAS_SEED_URI` | Existing Phase 2.1 seed-only secret; never selected as a Phase 3 connection or accessed by its bootstrap/integration fixtures |

Generate at least 32 random bytes privately; 48 is recommended: `node -e "process.stdout.write(require('node:crypto').randomBytes(48).toString('base64url'))"`. Capture directly into a secret manager/private environment rather than sharing terminal output. Validation cannot prove randomness; do not choose a memorable string. For staged rotation, move the old key to `SESSION_SECRET_PREVIOUS`, generate a new current key and restart all instances. Remove previous keys after the maximum lifetime and restart again; removing them immediately invalidates old signatures. Password rotation increments owner `authVersion`, invalidating authorization on the next request. These are separate operations.

The existing private environment was **not** supplied with new values. A runtime lacking `SESSION_SECRET` now intentionally fails before any database connection. Configure it privately before normal startup. Disabled email is valid and visible in the inbox; configuring SMTP must be a separate owner operation.

For local Vite `http://localhost:5173` and Express `http://localhost:8000`, set PORT=8000 through the process environment and allow exactly the Vite origin. Browser requests need `credentials: 'include'` both when obtaining the CSRF cookie and during login/actions. Fetch a new CSRF token after login because login regenerates the session. Use the same hostname on both sides (do not mix localhost and 127.0.0.1). Ports differ but remain same-site. No frontend request code was added here.

Production can use same-site HTTPS custom domains `portfolio.example.com` and `api.example.com`, or a same-origin Nginx `/api` proxy. Keep the API cookie host-only. Different provider domains may be cross-site and SameSite=Lax will not support credentialed fetches; prefer the same-site topology. A cross-site deployment requires a separately reviewed SameSite=None+Secure strategy, CSRF/origin controls and third-party-cookie compatibility; merely widening CORS does not solve it.

For local Nginx connecting over loopback, a possible explicit proxy setting is `127.0.0.1/32,::1/128`; trust only the actual deployment path and strip/overwrite incoming forwarding headers. Restrict direct backend access. For Render or another managed proxy, obtain its actual trusted source networks from current deployment configuration; do not assume a fixed hop count or trust all. Proxy behavior was simulated in tests, not deployed over real TLS.

Use a persistent backend service with lifecycle supervision, a stable secret across instances, reachable MongoDB/Atlas DNS and network access, least-privilege database access and permission for the declared additive indexes. No deployment was performed. The existing general limit remains 100 API requests/IP/minute with health/readiness exempt; login/contact add 15-minute limits and CSRF initialization adds 30/IP/15 minutes. All counters are in memory: acceptable for local/single-process development, reset on restart, not a distributed defense. Multi-instance production needs a shared limiter store and review of proxy/IP handling, monitoring, SMTP credentials/sender validation and backups.

## Owner bootstrap and API examples

These are **documentation commands**, separate from the automated commands actually executed below. Use Node 24. No command uses a password argument or an Atlas URI. Start a disposable local mongod separately; confirm it is your test instance. Generate a unique database name, and never point these steps at an application or Atlas database.

PowerShell from `server/`:

```powershell
$dbName = 'portfolio_cms_test_owner_' + [guid]::NewGuid().ToString('N')
$ownerUri = 'mongodb://127.0.0.1:27017/' + $dbName
# Review exact local host/database before any write; the CLI prints them again.
Write-Output "Target: 127.0.0.1 / $dbName"
$ownerCredential = Get-Credential -Message 'Disposable CMS owner (15+ characters, at most 72 UTF-8 bytes)'
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$ownerCredential.GetNetworkCredential().Password | node scripts/bootstrap-owner.js `
  --local-uri $ownerUri --confirm-db $dbName `
  --email $ownerCredential.UserName --password-stdin
```

The password is prompted without terminal echo, passed through stdin and never placed in command arguments/history literals. Do not use `echo actual-password`, an env example or a password flag. Avoid command transcripts that capture secrets. The CLI refuses interactive echoed stdin, credentials in a URI, non-loopback hosts, URI query options, application database names and missing/mismatched confirmation. It does not load `.env` or derive its target from `MONGODB_URI`/`ATLAS_SEED_URI`. Repeating for the same email is a no-op; a different identity fails. There is no default password. To rotate, prompt a new credential with the same email and repeat the command with **`--rotate-password`**; active sessions lose authorization. The CLI always hashes at cost 12.

For this isolated local test only, start the application in the same PowerShell process with explicit overrides (does not edit private files or change another process's configuration):

```powershell
$env:MONGODB_URI = $ownerUri
$env:SESSION_SECRET = node -e "process.stdout.write(require('node:crypto').randomBytes(48).toString('base64url'))"
$env:NODE_ENV = 'development'
$env:PORT = '8000'
$env:CORS_ORIGIN = 'http://localhost:5173'
$env:MAIL_ENABLED = 'false'
npm start
```

Use a separate PowerShell terminal for a cookie-jar session. `Get-Credential` keeps the password out of source/command literals:

```powershell
$base = 'http://localhost:8000/api/v1'
$csrf = Invoke-RestMethod "$base/admin/auth/csrf" -SessionVariable cmsCookies
$credential = Get-Credential -Message 'Disposable CMS owner login'
$loginBody = @{ email = $credential.UserName; password = $credential.GetNetworkCredential().Password } | ConvertTo-Json
Invoke-RestMethod "$base/admin/auth/login" -Method Post -WebSession $cmsCookies `
  -Headers @{ Origin = 'http://localhost:5173'; 'X-CSRF-Token' = $csrf.data.csrfToken } `
  -ContentType 'application/json' -Body $loginBody
$loginBody = $null
$csrf = Invoke-RestMethod "$base/admin/auth/csrf" -WebSession $cmsCookies
$headers = @{ Origin = 'http://localhost:5173'; 'X-CSRF-Token' = $csrf.data.csrfToken }
Invoke-RestMethod "$base/admin/auth/me" -WebSession $cmsCookies
Invoke-RestMethod "$base/admin/projects?status=draft&page=1&limit=20" -WebSession $cmsCookies
Invoke-RestMethod "$base/admin/auth/logout" -Method Post -WebSession $cmsCookies -Headers $headers
```

Equivalent curl cookie-jar flow (use `curl.exe` on Windows if needed) for token/profile reads:

```sh
curl -sS -c cms-cookies.txt http://localhost:8000/api/v1/admin/auth/csrf
# Login: supply a protected JSON stream with email/password to --data-binary @-;
# add approved Origin and the CSRF response token; read/write the same cookie jar.
# Never include a literal password in a shell command or committed JSON file.
curl -sS -b cms-cookies.txt http://localhost:8000/api/v1/admin/auth/me
```

Keep cookie jars private and remove them when finished. The PowerShell example above is the complete runnable login flow without password literals. A tokenless mutation returns 403; no owner session returns 401. These manual snippets were not executed against the user's databases.

## Executed verification

The host default Node 20.19.4 is outside the supported backend range. Checks used the already available isolated **Node 24.22.3**, with its bin directory prepended to PATH, and npm's installed CLI. MongoDB was the locally installed 7.0 executable. Commands never started the normal private-URI application.

The exact PowerShell launcher used from `server/` was:

```powershell
$env:PATH = (Resolve-Path -LiteralPath .local-tools/runtime/node_modules/node/bin).Path + [IO.Path]::PathSeparator + $env:PATH
& .\.local-tools\runtime\node_modules\node\bin\node.exe 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' test
& .\.local-tools\runtime\node_modules\node\bin\node.exe 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' run lint
& .\.local-tools\runtime\node_modules\node\bin\node.exe 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' run test:smoke -- 'C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe'
```

The frontend build used the same Node/npm CLI from repository root, with `server/` prepended to the runtime path:

```powershell
$env:PATH = (Resolve-Path -LiteralPath server/.local-tools/runtime/node_modules/node/bin).Path + [IO.Path]::PathSeparator + $env:PATH
& .\server\.local-tools\runtime\node_modules\node\bin\node.exe 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' run build
```

| Executed check | Actual result |
| --- | --- |
| Baseline `npm test` before Phase 3 edits | 107 passed, 0 failed |
| First expanded full run | 127 passed, 1 failed; old development fixture used bcrypt cost 4; fixed fixture to use 12 |
| Expanded full `npm test` | 136 passed, 0 failed, 0 skipped; security/integration included |
| `npm run lint` from `server/` | Exit 0, no diagnostics |
| Root `npm run build` | Exit 0; Vite 7.1.9, 690 modules, 17.91 seconds; large-chunk warning |
| `npm run test:smoke -- <local mongod executable>` | Exit 0; migration and lifecycle assertions passed |
| `npm ci --offline --cache .local-tools/npm-cache --no-audit --no-fund` | Exit 0; clean lockfile install, 210 packages |
| `npm audit --omit=dev --audit-level=high --cache .local-tools/npm-cache` | Exit 0; registry reported 0 backend production-dependency vulnerabilities; not a full application security audit |

Dependencies were added with `npm install --offline=false --cache D:\porflio\3d-portfolio\server\.local-tools\npm-cache --no-audit --no-fund express-session@1 bcryptjs@3 nodemailer@10 proxy-addr@2`, using the same Node 24/npm CLI launcher. Version metadata was queried before installation. Clean install and audit used that launcher as well. Test/build/smoke output was redirected with PowerShell `*>` to the ignored log files and the native exit code was checked before reporting results. Backend checks were repeated after implementation changes; the final full run and lint both passed after the clean install.

The smoke result was 47 inserted, rerun 0 inserted / 47 skipped, 17 source warnings; edits, timestamps/versions, unique indexes, version conflicts and public projections were retained. Seed preview added zero collections. Health/readiness, outage/liveness, reconnection, shutdown and unavailable-database startup were verified. These **47 records existed only in a temporary local database**, which the harness removed after stopping its own process.

New security/integration coverage includes manual CLI bootstrap/idempotency and rejected targets before password/network access; password bounds and rotation revocation; valid/invalid login and rate limits; session regeneration/forgery/logout/expiry/persistence/signing-key rotation; every admin resource's anonymous mutation guard; cross-session/missing/stale CSRF and disallowed Origins; credentialed CORS; all collection CRUD/review/publication/version/soft archive contracts; singleton creation; XORA/hidden/unverified content privacy; contact validation/honeypot/limits; storage-before-send; delivery and notification-state failures; bounded lease/retry behavior; inbox CAS/filtering/retention; sanitized responses/logs; and production-cookie forwarded-header simulation. The SMTP adapter itself is tested with an injected fake transport. There were no real email calls.

Detailed execution transcripts are local ignored artifacts in `server/.local-tools/phase3-*.log`; they contain only synthetic test data/sanitized targets. Final verification supplements and preservation counts are recorded below after the last checks.

Final confirmation: **136/136 tests passed, 0 failed, 0 skipped**, in 21.207 seconds, after the last functional/fixture changes and clean dependency install. Backend lint exited 0. The final smoke run also exited 0. Its exact target was `127.0.0.1 / portfolio_cms_smoke_43288`; one final-suite target was `127.0.0.1 / portfolio_cms_test_phase3_23628_676eac0ff662`. Hash comparison found 19 added and 19 modified source/documentation files as listed below, zero changes to the 125 protected files, and zero changes to the three existing seed implementation files. `git diff --exit-code -- src public index.html vite.config.js package.json package-lock.json eslint.config.js` also exited 0. Only explanatory documentation/test comments changed after this final suite.

## Database isolation and preservation evidence

- The initial runtime configuration was inspected through the established loader with sanitized metadata only; no connection was opened. Both real Atlas databases were treated as off-limits. The private seed URI was never retrieved, selected or used for a Phase 3 connection.
- Integration fixtures launch a new mongod process bound only to `127.0.0.1`, on an ephemeral port, in a freshly created temporary directory. Each fixture generates and validates `portfolio_cms_test_phase3_<pid>_<random>` before connecting, then checks the actual connected database name. Targets are printed as `ISOLATED_DATABASE` with the exact database and nonsecret loopback host.
- One actual passing-run target was `127.0.0.1 / portfolio_cms_test_phase3_38944_18a7b9e0627a`. Phase 3 integration fixtures never accept the application's environment URI and never call the private environment loader; their generated URI takes precedence even over fixture options. The pre-existing configuration-failure test does launch the regular entrypoint with an explicitly invalid process URI: its loader may read `.env`, but validation fails before any connection. Pre-existing Atlas-seed unit tests use synthetic fixture URIs and injected fake databases, never a real Atlas connection.
- The bootstrap CLI validation used an independently generated disposable URI and protected stdin. Its target diagnostic is emitted before connection; the test captures it and checks that the generated password never appears. Guards reject Atlas, credentials, URI options, runtime database names and missing confirmations.
- The existing smoke harness likewise constructs only a unique `portfolio_cms_smoke_<pid>` URI on its own ephemeral loopback mongod and now prints/validates `SMOKE_TARGET` before connecting. The final passing smoke target was `127.0.0.1 / portfolio_cms_smoke_43288`. It never loads the private URI. Local seed apply was confined to that disposable process; **no Atlas apply or real-database bootstrap was executed**.
- Cleanup stops only the harness's child process and verifies the resolved temp directory parent/prefix before removing that directory. It does not issue broad database drops, delete collections or touch a local MongoDB service.
- A pre-edit SHA-256 baseline was captured for all existing eligible source files plus both private environment files. Preservation checks found **125 protected files unchanged**, including frontend/source/assets/config and both private environment files; zero protected changes. Hashes are compared rather than relying solely on Git: these earlier backend/docs directories are still untracked in this checkout. Frontend production output is generated only in ignored `dist/`; local logs, dependency installations and hash manifests are also ignored artifacts.

## Exact added and modified files

New files (19):

```text
docs/backend-phase3.md
server/scripts/bootstrap-owner.js
server/src/config/isolation.js
server/src/config/persistence.js
server/src/modules/auth/auth.middleware.js
server/src/modules/auth/auth.model.js
server/src/modules/auth/auth.routes.js
server/src/modules/auth/auth.runtime.js
server/src/modules/auth/password.js
server/src/modules/auth/session.store.js
server/src/modules/messages/message.model.js
server/src/modules/messages/message.routes.js
server/src/modules/messages/message.service.js
server/src/modules/messages/message.validation.js
server/src/modules/messages/notifier.js
server/src/routes/admin-content.routes.js
server/tests/phase3.integration.test.js
server/tests/phase3.security.test.js
server/tests/support/disposableMongo.js
```

Modified files (19):

```text
docs/backend-roadmap.md
server/.env.example
server/README.md
server/package.json
server/package-lock.json
server/scripts/smoke-local.js
server/src/app.js
server/src/config/env.js
server/src/config/logger.js
server/src/middleware/security.js
server/src/modules/shared/admin.service.js
server/src/modules/shared/repository.js
server/src/routes/index.js
server/src/server.js
server/tests/content.api.test.js
server/tests/errors.test.js
server/tests/logging.test.js
server/tests/security.test.js
server/tests/support/fixtures.js
```

`admin.service.js` has only a comment change documenting the now-required controller guards; Phase 2 mutation rules are unchanged. Repository list sorting gained a bounded controller-selected option. Test fixture changes add generated secrets, retain isolated data injection and update only superseded route/CORS expectations. New production dependencies are express-session, bcryptjs, nodemailer and proxy-addr, recorded in the backend lockfile only. No file outside `server/` and `docs/` was edited.

## Remaining risks and Phase 4 assessment

Phase 4 can be approved separately for development against disposable/local fixtures using these API contracts. It has not begun. A live Atlas-backed admin workflow is blocked on a separately authorized secure owner-provisioning path and private runtime configuration; the current CLI intentionally refuses application/Atlas databases. The dashboard should support CSRF refresh after login, 409 reload/retry, explicit review/verification/publication, archived records, safe text rendering, and notification retry uncertainty.

Actual Atlas connectivity, contents, permissions/index rollout, owner creation, HTTPS termination, real browser cookie behavior, deployed Render/Nginx trust settings, distributed limits, real SMTP acceptance/delivery and provider sender validation were **not tested**. No production readiness claim follows from disposable local tests. OS signal delivery and visual 3D animation behavior were not exercised; lifecycle shutdown was invoked through its tested function, and unchanged frontend hashes plus the build provide preservation evidence.

The 17 existing migration warnings remain: a missing hair-analysis image, placeholder links, conflicting XORA content, owner/endorsement review, metrics and social-homepage verification. No imported content was published. The large frontend bundle warning remains unchanged in scope. Review retention/backups, database and session access permissions, provider crash recovery and operational secret rotation before deployment. The Atlas credential supplied in the IDE context earlier in this conversation should be rotated privately; it was not copied into code/docs/tests or used to connect during this phase.
