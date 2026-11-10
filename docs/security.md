# Security

This document describes the security model as implemented. The review of the
original code is in [`audit-2026-11.md`](audit-2026-11.md). To report a
vulnerability see [`../SECURITY.md`](../SECURITY.md).

## Threat model

| Asset | Threat | Main controls |
|---|---|---|
| Accounts | Credential stuffing, brute force, session theft | Argon2id, auth rate limit, HttpOnly cookies, refresh rotation with reuse detection |
| Solve history | Another user reading, changing or deleting it (IDOR) | Every query scoped by the authenticated user id; 404 for foreign ids |
| Sessions | CSRF from another site | `SameSite=Lax` cookies plus Origin/Referer check on writes |
| Users' spreadsheets | Formula injection through exported scrambles | Scrambles validated against WCA notation; CSV fields guarded |
| Service | Abuse, oversized payloads | Global and auth throttling, body limits, validated DTOs |
| Secrets | Leak through Git, images or logs | `.env` ignored, Gitleaks in CI, log redaction |

Attackers considered: anonymous internet users and authenticated users
attacking other users. Out of scope: a compromised host or Docker daemon.

## Authentication

| Aspect | Implementation |
|---|---|
| Password hashing | Argon2id, m=19 MiB, t=2, p=1 (OWASP 2024 minimum), in `users/password.service.ts` |
| Password policy | 8 to 128 characters with at least one letter and one number; the client mirrors the rule |
| Credential errors | One message for unknown e-mail and wrong password; a dummy Argon2 verification equalises timing |
| Session | 15-minute JWT access cookie `cst_access` and a 30-day opaque refresh cookie `cst_refresh` |
| Cookie flags | `HttpOnly`, `SameSite=Lax`, `Secure` when `NODE_ENV=production` or `COOKIE_SECURE=true` |
| Refresh | Rotated on every use; presenting an already used refresh token revokes every session of that user and is logged |
| Logout | Revokes the current refresh token; "log out everywhere" revokes all |
| Revocation | Password change and password reset revoke every refresh token |
| E-mail verification | Single-use token, 24 h, stored as a SHA-256 hash; consumed by a POST from the page, so link previews do not burn it |
| Password reset | Single-use token, 1 h; a new request invalidates older links; identical response for unknown e-mails |
| Rate limits | Per IP: 120 requests per minute globally, 10 per minute on signup, login, verification and reset endpoints |
| MFA | Not implemented; listed as a future improvement |

## Authorization

- One role. Every solve and account endpoint requires `JwtAuthGuard`;
  nothing relies on the UI for protection.
- `SolvesService` filters every read, update and delete by `user_id`. A
  solve id belonging to someone else answers **404**, so existence is not
  disclosed. Ids are UUIDs and validated with `ParseUUIDPipe`.
- The users API exposes only the current user (`/users/me`). Changing the
  password needs the current password; deleting the account needs the
  password and cascades to solves and tokens.
- Mass assignment is blocked by the global `ValidationPipe` (`whitelist`,
  `forbidNonWhitelisted`) and DTOs that expose only editable fields. The
  owner of a solve can never be set by the client.

## Input validation

- Puzzle: one of `222` to `777`. Time: integer 1 to 86,400,000 ms, also
  enforced by a database check constraint. Penalty: enum.
- Scramble: at most 600 characters and must match WCA move notation
  (`SCRAMBLE_PATTERN` in `solves/puzzles.ts`).
- `clientId`: UUID, unique per user. A replay with the same payload answers
  200 with the stored solve; the same id with a different payload answers 409.
- Pagination: `limit` at most 100 for lists, 10 to 1000 for the trend.

## CSV export

`solves/csv.ts` quotes fields per RFC 4180 and prefixes any value starting
with `=`, `+`, `-`, `@`, tab or carriage return with a single quote, so
spreadsheet applications treat it as text. The response is
`text/csv; charset=utf-8` with `Cache-Control: no-store`, streamed in batches.

## HTTP hardening

**API** (Helmet in `bootstrap.ts`): CSP `default-src 'none'; frame-ancestors 'none'`
(JSON only; a relaxed policy applies only to Swagger UI, which is off in
production), `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: same-site`,
HSTS in production, `x-powered-by` removed. CORS uses an explicit allow-list
with credentials. JSON body limit 1 MB.

**Web** (nginx, `client/nginx/default.conf.template`): CSP
`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`,
`X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`,
`Permissions-Policy` disabling camera, microphone, geolocation and payment,
`Cross-Origin-Opener-Policy: same-origin`, body limit 64 KB. Scripts are
same-origin only: the SPA has no inline script.

**Edge** (Caddy, production): TLS with automatic certificates, HSTS, the
`Server` header removed, `/metrics` answers 404.

**CSRF:** `CsrfOriginMiddleware` rejects cookie-bearing `POST`, `PATCH`,
`PUT` and `DELETE` requests whose `Origin` (or `Referer`) is not `APP_URL`
or in `CORS_ORIGINS`. Requests without cookies (Bearer API clients) are not
CSRF-relevant and pass.

**Client IPs:** the API trusts exactly one proxy hop (`TRUST_PROXY=true`).
Caddy and the web container's nginx both overwrite `X-Forwarded-For`, so a
client cannot spoof its address to escape rate limits.

**Open redirects:** the `?redirect=` parameter after login accepts only
local paths (`lib/ids.ts`, unit tested).

## Secrets

- Never in the repository. `.env` files are ignored and `.env.example` holds
  placeholders only. Gitleaks scans the full history in CI.
- `JWT_SECRET` must be at least 32 characters; the API refuses to start
  otherwise (Joi validation at boot).
- Production secrets live in the server's `.env` (mode 600) and in GitHub
  Actions secrets. Images contain no secrets.

## Logging and privacy

- pino redacts `Authorization`, `Cookie` and `Set-Cookie` headers; request
  bodies are not logged. Health and metrics requests are not logged.
- Sentry (optional) runs with `sendDefaultPii: false` and strips cookies and
  auth headers before sending.
- Expired tokens are purged every six hours, one day after expiry.

## Audit findings resolved

All 37 findings in `audit-2026-11.md` are addressed in 1.0. The critical and
high security ones:

- the database dropped on every boot (`dropSchema: true`);
- solve IDOR on read, update and delete;
- unauthenticated `GET /user` listing every user with password hashes and
  unauthenticated `DELETE /user/:id`;
- password hashes in responses through an eager relation;
- mass assignment of the solve owner;
- CORS allowing every origin;
- a JWT in `localStorage` without refresh or revocation;
- no rate limiting on credential endpoints.

## Known limitations

- **Rate limits are in-memory** per API process. With several replicas, use
  the throttler's Redis storage.
- **Access tokens stay valid until expiry** (at most 15 minutes) after a
  revocation, by design of stateless JWTs.
- **`style-src 'unsafe-inline'`** remains in the web CSP for inline style
  attributes used by the chart library and toasts. Scripts are not affected.
- The local, untracked `server/.env` of the original project contained a
  commented-out hosted database password. If that database still exists, its
  password must be rotated at the provider.
- No formal compliance assessment (GDPR, SOC 2) has been performed.
