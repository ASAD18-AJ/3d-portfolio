# Codex Prompt — Phase 1: Backend Foundation for 3D Portfolio CMS

You are a **senior backend engineer** implementing Phase 1 of the backend for my current 3D React portfolio. The owner has approved **Option B: Full Portfolio CMS**.

**IMPORTANT:** First inspect the actual checked-out repository and read `docs/portfolio-cms-architecture.md` if present. Do not assume the repo matches a description without verifying it. The source frontend is built with React + Vite + Three.js + GSAP. Preserve it exactly in this phase.

## Objective

Build a reliable, testable, secure **backend foundation only** using a modular monolith at `server/`. This is Phase 1, not the full CMS. **Do not implement business modules, authentication, the dashboard, or frontend API integration yet.**

## Locked technical decisions

- JavaScript ES modules, Node.js maintained LTS version compatible with dependencies.
- Express.js, MongoDB, Mongoose.
- Zod for strict environment validation; use it for request validation in later phases.
- JSON REST API prefix `/api/v1`.
- Standard API success: `{ success: true, data: ... }` (optional `meta`).
- Standard API error: `{ success: false, error: { code, message, details? }, requestId }`.
- Server-side MongoDB-backed, HttpOnly cookie sessions for a **single owner** in Phase 3 (not JWT or public registration). Do not implement sessions yet in Phase 1.
- Maintain a mono-repository: `src/` and `public/` remain frontend, `server/` is backend, `docs/` for docs.

## Task A — Inspect and baseline

1. Inspect `package.json`, source tree, `src/constants/index.js`, `src/App.jsx`, the contact section, and 3D asset dependencies.
2. Record relevant findings briefly before editing.
3. Identify existing scripts, Node configuration, and risks.
4. Do **not** refactor, format, or modify existing frontend components or static content.

## Task B — Build server foundation

Create only necessary files such as:

```text
server/
  package.json
  .env.example
  .gitignore                 # only if needed
  README.md
  src/
    app.js
    server.js
    config/
      env.js
      db.js
      logger.js
    middleware/
      requestId.js
      notFound.js
      errorHandler.js
    routes/
      index.js
      health.routes.js
  tests/
    health.test.js
    errors.test.js
```

You may adjust file names as justified by the repository, but keep architecture straightforward and consistent. Do not create dozens of placeholder module files for future functionality.

Implement:

1. Express app separated from server bootstrapping for testability.
2. `PORT`, `NODE_ENV`, `MONGODB_URI`, `CORS_ORIGIN`, `LOG_LEVEL` environment configuration; strict validation and helpful startup error messages without logging secrets. Use `server/.env` locally, excluded from git, and a safe `server/.env.example` with placeholders only.
3. Mongoose database connection with connection status reporting, connection timeouts, sensible error logging, and graceful shutdown on `SIGINT`/`SIGTERM`.
4. `GET /api/v1/health`: liveness, HTTP 200 and stable JSON; must not misrepresent MongoDB as connected.
5. `GET /api/v1/ready`: HTTP 200 when MongoDB is connected, HTTP 503 when disconnected; correctly test this behavior.
6. `helmet`, strict JSON body-size limit, explicit allowed frontend origin(s), request ID, request logging, and general API rate limiting. Credentials must never be logged.
7. One consistent 404 handler and one centralized error handler; no stack traces returned to client in production.
8. Handle malformed JSON and unexpected errors using consistent error envelopes and suitable HTTP status codes.
9. No `*` wildcard allowed-origin with credentials; no open admin routes. Avoid speculative security middleware that breaks simple health checks.
10. Make failure to connect to MongoDB obvious and non-silent; document local prerequisites. Do not fake successful connections.

If startup waits for the DB before listening, document that behavior and keep readiness semantics valid after a connection drop. If you use the opposite pattern, ensure readiness returns 503 until ready. Do not leave a process indefinitely claiming success when unavailable.

## Task C — Tests and scripts

- Use a lightweight test approach such as the Node.js built-in test runner with Supertest, or a similarly straightforward established setup.
- Tests must NOT require a real cloud MongoDB, real email credentials, or network connectivity.
- Cover `health`, `ready` connected/disconnected, unknown route 404, malformed JSON 400, and an unexpected error 500 without leaking a stack.
- Add scripts `dev`, `start`, `test`, `lint` (if lint is configured) to `server/package.json`.
- If you choose a linter, configure it only inside `server/` unless there is a compelling compatibility reason.
- Provide `server/README.md` with setup, environment values, start/test commands and `curl` examples.
- Ensure the repository root frontend scripts still work unchanged.

## Task D — Documentation

Create or update:
- `docs/backend-phase1.md`: implementation summary, design rationale, environment keys, API behavior, security decisions, and actual test commands/results.
- `docs/backend-roadmap.md`: short ordered Phase 2–7 plan; identify what **has not** been implemented.

If the architecture document exists, do not rewrite it without explaining why a contract must change.

## Strict boundaries

- **Do not touch** `src/`, `public/`, `index.html`, Vite config, existing frontend package dependencies, or 3D model/image assets.
- Do not build project models, project CRUD, blog, analytics, contact handling, uploads, seed script, admin login, or the React admin dashboard in Phase 1.
- Do not create a public signup or registration endpoint.
- Do not add fake data or invent secrets; no committed `.env`.
- Do not deploy. No external service configuration beyond local placeholders.
- Do not change the current UI or break frontend builds.
- If a blocking issue appears, make the smallest safe correction within `server/` and document it.

## Required acceptance checks

1. From `server/`, clean install succeeds using its committed lockfile.
2. `npm test` succeeds and reports the cases above.
3. Lint passes if configured.
4. Server starts with valid configuration and reachable MongoDB, logs useful startup status, and listens on configured port.
5. `GET /api/v1/health` returns `200` with JSON.
6. `GET /api/v1/ready` returns `200` connected / `503` disconnected.
7. Invalid env values fail safely; no credentials or stack traces leak to clients.
8. Existing frontend files are unchanged (`git diff` confirms this).
9. Root `npm run build` should still pass if dependencies are installed; otherwise state explicitly why it was not run.

## Final report format

After implementation, respond with:

| Item | Result |
|---|---|
| Files added/modified | Exact paths |
| Endpoints implemented | Methods and paths |
| Environment setup | Required keys; no values/secrets |
| Tests run | Commands and factual results |
| Security checks | What is actually in place |
| Known limitations | Honest, specific |
| Phase 2 readiness | Ready / Blocked and why |

**Stop after Phase 1. Do not begin Phase 2 until I approve it.**
