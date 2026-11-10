# ADR 0008: Single host with Docker Compose and Caddy

- Status: Accepted
- Date: 2026-11-10

## Context

The original repository pointed at three different hosts and a `vercel.json`
for a file that did not exist (audit finding 35). The app needs HTTPS,
backups and repeatable deploys at portfolio-scale traffic, without a budget
for managed Kubernetes.

## Decision

- One Linux VM runs Docker Compose (`compose.yml` + `compose.prod.yml`):
  Caddy (automatic Let's Encrypt), the web container, the API and PostgreSQL
  with a named volume. Only Caddy publishes ports.
- Images are built and scanned in CI and published to GHCR on tagged
  releases. The server pulls them by tag through `scripts/deploy.sh`, which
  backs up, migrates, rolls out and smoke-tests.
- Terraform is not used: one VM does not justify it, and no provider is
  chosen yet.

## Consequences

- Cheap and easy to reason about. Rollback is redeploying the previous tag
  (plus a restore if a migration must be undone).
- The database shares the host. Moving to managed PostgreSQL is a
  `DATABASE_URL`, `DATABASE_SSL=true` and optional `DATABASE_CA_CERT` change.
- No zero-downtime guarantee: `docker compose up -d` restarts containers in
  seconds. Blue/green would need two API replicas behind Caddy.

## Alternatives

- **PaaS (Render, Fly.io, Railway).** Less operations work but ties the
  deployment to one vendor's configuration format; still viable later since
  the images are standard.
- **Kubernetes.** Operational overhead far beyond the need.
