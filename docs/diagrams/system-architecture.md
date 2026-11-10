# System architecture

```mermaid
flowchart LR
  User((Cuber's browser))

  subgraph Edge
    Caddy["Caddy (production only)<br/>TLS, HSTS, routing"]
    Nginx["nginx in web image :8080<br/>SPA files, CSP, /api proxy"]
  end

  subgraph API["NestJS API :4000"]
    MW["pino request id → Helmet → CORS →<br/>CSRF origin check → throttler"]
    Auth[auth]
    Users[users]
    Solves["solves<br/>stats engine, CSV export"]
    Health[health]
    Metrics["metrics /metrics"]
    Mail[mail]
  end

  DB[("PostgreSQL 17<br/>users · solves · auth_tokens")]
  SMTP["SMTP<br/>(Mailpit locally)"]
  Sentry["Sentry<br/>(optional)"]
  Prom["Prometheus scraper<br/>(private network)"]

  User -- HTTPS --> Caddy
  Caddy -- "/api/*" --> MW
  Caddy -- "everything else" --> Nginx
  User -. "local: http://localhost:3100" .-> Nginx
  Nginx -. "/api/* (local)" .-> MW
  MW --> Auth & Users & Solves & Health
  Auth --> DB
  Users --> DB
  Solves --> DB
  Health --> DB
  Auth --> Mail --> SMTP
  API -. "5xx errors" .-> Sentry
  Prom -. scrape .-> Metrics
```

## Client structure

```mermaid
flowchart TB
  Router["React Router<br/>public and guarded routes"]
  Pages["Pages: Landing, Timer, Solves,<br/>Progress (lazy), Account, auth pages"]
  Timer["timerMachine (pure reducer)<br/>+ useTimer (keyboard/pointer)"]
  Scramble["scramble generators<br/>(NxN, random-move)"]
  RTKQ["RTK Query api<br/>tags per puzzle"]
  Base["baseQueryWithRefresh<br/>401 → one shared refresh → retry"]
  Prefs["preferences slice<br/>localStorage"]

  Router --> Pages
  Pages --> Timer
  Pages --> Scramble
  Pages --> RTKQ --> Base -- "fetch /api/v1 (same origin, cookies)" --> API[(API)]
  Pages --> Prefs
```
