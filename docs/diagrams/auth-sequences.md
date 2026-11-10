# Auth sequences

## Login

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant D as PostgreSQL
  B->>A: POST /api/v1/auth/login {email, password}
  Note over A: auth throttle bucket (10/min/IP)
  A->>D: SELECT user by email
  A->>A: argon2.verify(hash, password)
  alt wrong e-mail or password
    A-->>B: 401 "Email or password is incorrect"
  else ok
    A->>D: INSERT auth_tokens (refresh, sha256(token), expires_at)
    A-->>B: 200 {user, accessTokenExpiresIn}<br/>Set-Cookie cst_access (JWT 15m), cst_refresh (opaque 30d)
  end
```

## Expired access token: refresh with rotation

```mermaid
sequenceDiagram
  participant B as Browser (RTK Query)
  participant A as API
  participant D as PostgreSQL
  B->>A: GET /api/v1/solves/stats (expired cst_access)
  A-->>B: 401
  Note over B: one shared refresh for all concurrent 401s
  B->>A: POST /api/v1/auth/refresh (cst_refresh)
  A->>D: find active token by hash
  A->>D: UPDATE used_at WHERE id AND used_at IS NULL
  alt consumed (affected = 1)
    A->>D: INSERT new refresh token
    A-->>B: 200 + new cookies
    B->>A: retry GET /api/v1/solves/stats
    A-->>B: 200
  else token already used (reuse = likely theft)
    A->>D: revoke every refresh token of the user
    A-->>B: 401 + cookies cleared
    Note over B: user is anonymous, guard redirects to /login
  end
```

## Password reset

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant D as PostgreSQL
  participant M as SMTP
  B->>A: POST /auth/password/forgot {email}
  A-->>B: 202 (same answer whether or not the account exists)
  opt account exists
    A->>D: revoke older reset tokens, INSERT new (1h)
    A->>M: e-mail with /reset-password?token=...
  end
  B->>A: POST /auth/password/reset {token, password}
  A->>D: BEGIN; consume token; set new hash;<br/>revoke all refresh tokens; COMMIT
  A-->>B: 204
```

## Cross-site write blocked

```mermaid
sequenceDiagram
  participant E as evil.example page
  participant B as Browser
  participant A as API
  E->>B: form POST to /api/v1/solves
  Note over B: SameSite=Lax: cookies normally not sent cross-site
  B->>A: POST with Origin: https://evil.example (+ cookie, older browsers)
  A-->>B: 403 Cross-site request blocked (CsrfOriginMiddleware)
```
