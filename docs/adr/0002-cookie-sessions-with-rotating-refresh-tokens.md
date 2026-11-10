# ADR 0002: HttpOnly cookie sessions with short JWTs and rotating refresh tokens

- Status: Accepted
- Date: 2026-11-10

## Context

The original app kept a JWT in `localStorage`, readable by any injected
script, valid for an hour, with no refresh and no server-side logout
(audit finding 7). Requirements: XSS must not be able to read the session,
sessions must be revocable (logout everywhere, password change, reset), and
the timer must not lose a solve because a token expired mid-session.

## Decision

- Access token: 15-minute HS256 JWT in the `cst_access` cookie.
- Refresh token: 32 random bytes in the `cst_refresh` cookie, stored only as a
  SHA-256 hash in `auth_tokens`, 30 days by default.
- Both cookies are `HttpOnly`, `SameSite=Lax` and `Secure` in production.
  The access cookie has `Path=/`; the refresh cookie has
  `Path=/api/v1/auth`, so it is only sent to refresh and logout. Tokens never appear in response bodies.
- Each refresh consumes the token with a conditional update
  (`used_at IS NULL`) and issues a new pair. Presenting an already-consumed
  token revokes every refresh token of that user.
- The client refreshes transparently on `401`, with one shared refresh for
  concurrent requests, then retries the original request.
- A `Bearer` header is also accepted, for API clients, Swagger and load tests.

## Consequences

- Requests are authenticated without a database lookup. Revocation takes
  effect within one access-token lifetime, 15 minutes at most.
- Cookie auth needs CSRF protection: `SameSite=Lax` plus an Origin/Referer
  allow-list check on cookie-bearing writes (`CsrfOriginMiddleware`).
- The browser must reach the API on the same origin
  ([ADR 0005](0005-same-origin-routing.md)).

## Alternatives

- **Server-side session table, looked up per request.** Simpler revocation but
  a database read on every request, including the timer's frequent stats reads.
- **Long-lived JWT in `localStorage`.** Readable by XSS and not revocable.
