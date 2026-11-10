# Deployment diagram

Single-host production topology (`compose.yml` + `compose.prod.yml`). See
[ADR 0008](../adr/0008-single-host-docker-deployment.md) and
[deployment.md](../deployment.md).

```mermaid
flowchart TB
  Internet((Internet)) -- "80/443 only" --> FW

  subgraph Host["Linux VM (Docker Engine)"]
    FW["Host firewall<br/>allow 22 (admin IPs), 80, 443"]
    subgraph Net["Docker network: cstimer_default (private)"]
      Caddy["caddy:2.10<br/>Let's Encrypt certs<br/>volume: caddy_data"]
      Web["cstimer-web<br/>nginx-unprivileged :8080<br/>static SPA, healthcheck"]
      Api["cstimer-api<br/>NestJS :4000<br/>non-root, tini, healthcheck"]
      Db[("postgres:17.6<br/>volume: pgdata<br/>no published port")]
    end
    Backups["backups/<br/>pg_dump custom format<br/>14-day retention + off-site copy"]
  end

  FW --> Caddy
  Caddy -- "/api/*" --> Api
  Caddy -- "/metrics → 404" --> Caddy
  Caddy -- "everything else" --> Web
  Api --> Db
  Db -. "scripts/backup-db.sh (cron)" .-> Backups

  GH["GitHub Actions<br/>CI · image scan · release"] -- "push images" --> GHCR[(ghcr.io)]
  GH -- "SSH: scripts/deploy.sh<br/>(after environment approval)" --> Host
  Host -- "docker pull" --> GHCR
```

## Local stack

```mermaid
flowchart LR
  Dev((Developer browser)) -- "localhost:3100" --> Web["web (nginx :8080)"]
  Web -- "/api/*" --> Api["api :4000<br/>(host 127.0.0.1:4100)"]
  Api --> Db[("db<br/>host 127.0.0.1:5434")]
  Api --> Mailpit["mailpit<br/>UI 127.0.0.1:8026"]
```

The `migrate` and `seed` one-off services sit in the `tools` profile and run
the same API image with a different entrypoint command.
