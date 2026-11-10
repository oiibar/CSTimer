# Architecture

CS Timer is a speedcubing timer: users time solves of 2x2 to 7x7 cubes, and
the app keeps their history and computes WCA-style statistics. It is a
single-page React client and a NestJS API backed by PostgreSQL, deployed as
Docker containers on one host.

Diagrams: [system](diagrams/system-architecture.md) ·
[database](diagrams/database-erd.md) · [auth flows](diagrams/auth-sequences.md) ·
[timer state machine](diagrams/timer-state-machine.md) ·
[deployment](diagrams/deployment.md). Decisions: [ADRs](adr/).

## Components

| Component | Tech | Responsibility |
|---|---|---|
| Web (`client/`) | React 19, React Router 7, Redux Toolkit + RTK Query, Vite 7, Tailwind 3, Recharts | Timer UI, scramble generation, history, charts, account pages. Built to static files and served by nginx. |
| API (`server/`) | NestJS 11, TypeORM, class-validator, Argon2id, pino, prom-client, Terminus | Auth and sessions, solve storage, statistics, CSV export, health and metrics. |
| Database | PostgreSQL 17 | Users, solves, auth tokens. Schema owned by migrations. |
| Edge | nginx (in the web image), Caddy in production | Same-origin routing of `/api`, security headers, TLS (Caddy). |
| Mail | SMTP (Mailpit locally) | Verification and password-reset e-mails. |

The API is a modular monolith ([ADR 0001](adr/0001-modular-monolith.md)):

| Module | Contents |
|---|---|
| `config` | Joi-validated environment, typed `AppConfigService`. The process refuses to start on invalid config. |
| `database` | TypeORM options shared by the app, migration CLI and seed (`typeorm.config.ts`), migrations, seed. |
| `auth` | Signup, login, refresh rotation, logout, e-mail verification, password reset, JWT strategy and guard, periodic purge of expired tokens. |
| `users` | Current-user profile, password change, account deletion, Argon2id hashing. |
| `solves` | Solve CRUD, idempotent create, statistics engine (`stats.ts`), trend data, streamed CSV export. |
| `mail` | Templated e-mails over SMTP, or a log transport for tests. |
| `health` | Liveness and readiness (database ping) via Terminus. |
| `metrics` | Prometheus registry, per-request RED metrics interceptor, `GET /metrics`. |
| `common` | Exception filter, CSRF origin middleware, decorators, validators. |

## Request flow

```
browser ─▶ nginx (web container) or Caddy (prod) ─▶ API ─▶ PostgreSQL
           /api/* proxied, everything else is the SPA
```

Inside the API, in order (`bootstrap.ts`, `app.module.ts`):

1. **pino-http** assigns a request id: a well-formed incoming `X-Request-Id`
   (8–64 chars of `[A-Za-z0-9._-]`) is reused, otherwise a UUID is minted. It
   is echoed in the response header. Credentials, cookies and token fields are
   redacted from logs. Health and metrics requests are not logged.
2. **Helmet** sets a `default-src 'none'` CSP for JSON responses (relaxed only
   for Swagger UI under `/api/docs`), and HSTS in production.
3. Body parsers (JSON limit 1 MB), cookie parser, CORS (allow-list from
   `CORS_ORIGINS`, credentials on).
4. **CsrfOriginMiddleware**: a state-changing request that carries a cookie
   must send an `Origin` or `Referer` from the allow-list, otherwise `403`.
5. **ThrottlerGuard**: a default bucket (120 requests per 60 s per IP) and an
   `auth` bucket (10 per 60 s) on credential and token endpoints only.
6. **JwtAuthGuard** on protected routes: the access token is read from the
   `cst_access` cookie or an `Authorization: Bearer` header.
7. **ValidationPipe** with `whitelist` and `forbidNonWhitelisted`: unknown
   properties are rejected.
8. Controller → service. Services scope every solve query by the caller's
   user id, so another user's solve is indistinguishable from a missing one
   (`404`).
9. **AllExceptionsFilter** turns every error into one JSON shape with the
   request id. Postgres unique violations become `409`, constraint violations
   `400`, anything else `500` without internals. 5xx errors are logged and
   sent to Sentry when configured.
10. **MetricsInterceptor** records `http_requests_total` and
    `http_request_duration_seconds` labelled by method, route template and
    status.

`trust proxy` is set to exactly one hop when `TRUST_PROXY=true`, because both
nginx and Caddy overwrite `X-Forwarded-For`. Rate limiting therefore uses the
real client address and cannot be bypassed with a forged header.

## Authentication and sessions

See [ADR 0002](adr/0002-cookie-sessions-with-rotating-refresh-tokens.md) and the
[sequence diagrams](diagrams/auth-sequences.md).

- Passwords are hashed with Argon2id. Login answers the same `401` for an
  unknown e-mail and a wrong password.
- A session is two HttpOnly, `SameSite=Lax` cookies (`Secure` in production):
  `cst_access`, a 15-minute HS256 JWT, and `cst_refresh`, 32 random bytes
  stored only as a SHA-256 hash in `auth_tokens` (30-day default).
- Every refresh consumes the refresh token atomically and issues a new pair.
  Presenting an already-used token revokes all of that user's sessions.
- Password change and reset revoke every session. "Log out everywhere" does
  the same on request.
- Verification and reset tokens are single-use, hashed, and expire after 24 h
  and 1 h. Forgot-password always answers `202`, so it does not reveal which
  e-mails are registered.
- Tokens never appear in response bodies. Expired tokens are purged every
  6 hours.

## Web client

- **Routing** (`app/router.tsx`): public pages (landing, login, signup,
  forgot/reset password, verify e-mail) and protected pages (timer, solves,
  progress, account) behind a guard that redirects to
  `/login?redirect=<path>`. `safeRedirect` only accepts same-site paths. The
  progress page, which pulls in Recharts, is lazy-loaded.
- **Server state** lives in RTK Query (`api/endpoints.ts`). Queries provide
  per-puzzle tags (`Solves`, `Stats`, `Trend`, plus `Summary` and `Me`).
  Solve mutations invalidate the tags of their puzzle, so the stats panel,
  recent list and chart refetch after each change.
- **Session handling** (`api/baseApi.ts`): on a `401` the base query calls
  `/auth/refresh` once, shares that single refresh between concurrent
  requests, and retries. If refresh fails, the user is anonymous.
- **Local state** is limited to preferences (puzzle, inspection, hide time
  while running), persisted to `localStorage` with failure-tolerant access.
- **Saving solves**: the timer page creates a `clientId` (UUID v4) when a
  solve finishes. A failed save shows a Retry button that resends the same
  payload, so a retry can never create a duplicate
  ([ADR 0003](adr/0003-idempotent-solve-creation.md)).
- **Scrambles** are generated in the browser for every NxN cube
  ([ADR 0006](adr/0006-random-move-scrambles.md)). The API validates that a
  scramble is a well-formed move sequence before storing it.

### Timer

The timer is a pure reducer (`features/timer/timerMachine.ts`) with phases
`idle`, `inspecting`, `holding`, `ready`, `running` and `stopped`
([diagram](diagrams/timer-state-machine.md)). The `useTimer` hook only turns
keyboard (space, Escape) and pointer events into `press`, `release`, `tick`
and `cancel` events, timestamped with `performance.now()`.

- The solver must hold for 300 ms before release starts the timer. An early
  release is a false start and changes nothing.
- Key repeat is ignored through a `pressed` flag. An `armed` flag ensures the
  release of the press that stopped the timer never starts inspection.
- With WCA inspection on, starting after 15 s adds +2 and after 17 s is a DNF.
- While a solve is in progress, page chrome fades (`body[data-timing]`).

## Statistics engine

`server/src/solves/stats.ts` is pure and unit-tested
([ADR 0007](adr/0007-server-computed-statistics.md)).

- A +2 adds 2000 ms. A DNF ranks worse than any time.
- mo3 is a plain mean; any DNF makes it a DNF.
- aoN for N in 5, 12, 50, 100 drops ceil(5% of N) results from each end and
  averages the rest. More DNFs than the trim count make the average a DNF.
- `GET /solves/stats` returns current and best single, mo3, ao5, ao12, ao50
  and ao100, plus count, DNF count and the mean of finished solves.
- `GET /solves/trend` returns the last N solves with rolling ao5 and ao12
  computed over the full history.

Windows are kept sorted incrementally, so computing every best average is
O(n·N) rather than re-sorting each window.

## Observability

| Signal | Where |
|---|---|
| Logs | pino JSON to stdout (pretty in development), one line per request with request id, method, URL, status, latency. Secrets redacted. |
| Request ids | `X-Request-Id` on every response; included in every error body; shown in bug-report template. |
| Metrics | `GET /metrics` (Prometheus): Node.js defaults prefixed `cstimer_`, `http_requests_total`, `http_request_duration_seconds`. Not routed publicly by nginx or Caddy. |
| Health | `GET /api/v1/health/live` (process up) and `GET /api/v1/health/ready` (database ping, 1.5 s timeout). Used by Docker healthchecks and Caddy. |
| Errors | Sentry, only when `SENTRY_DSN` is set. Cookies, auth headers and bodies are stripped before sending. |

## Configuration

All configuration is environment variables, validated at start-up
(`server/src/config/env.validation.ts`). `.env.example` documents them;
real `.env` files are git-ignored. `JWT_SECRET` must be at least 32
characters.
