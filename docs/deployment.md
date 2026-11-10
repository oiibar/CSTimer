# Deployment

> **Status:** deployment is prepared and the production configuration is
> validated (`docker compose -f compose.yml -f compose.prod.yml config`,
> `caddy validate`), but no public environment has been provisioned.
> Nothing in this repository claims a live deployment.

Target: one Linux VM with Docker Engine. Caddy terminates TLS and routes
`/api/*` to the API and everything else to the web container (nginx serving
the built SPA).

## Environments

| Environment | How it runs | Config |
|---|---|---|
| Local | `docker compose up -d --build --wait` (or `npm run start:dev` / `npm run dev`) | `.env` from `.env.example`; Mailpit; Swagger on; ports 3100, 4100, 5434, 8026 on 127.0.0.1 |
| Test / CI | GitHub Actions; Postgres service container; Compose stack for Playwright | `server/test/setup-env.ts`, generated secret |
| Staging (optional) | Same as production with another `DOMAIN` and Compose project name | Its own `.env`, database and secrets |
| Production | `compose.yml` + `compose.prod.yml` behind Caddy | Server `.env` (mode 600) |

`compose.prod.yml` removes every published port except Caddy's 80 and 443,
requires a strong `POSTGRES_PASSWORD`, forces secure cookies, real SMTP and
`SWAGGER_ENABLED=false`, disables Mailpit, builds the web image with
`SITE_URL=https://$DOMAIN` (used for `robots.txt` and `sitemap.xml`), and
rotates logs at 10 MB × 5 files per service.

## Environment variables (production)

| Variable | Required | Notes |
|---|---|---|
| `JWT_SECRET` | yes | At least 32 characters: `openssl rand -hex 48` |
| `POSTGRES_PASSWORD` | yes | Strong value; `POSTGRES_USER` and `POSTGRES_DB` default to `cstimer` |
| `DOMAIN`, `ACME_EMAIL` | yes | Caddy obtains Let's Encrypt certificates for `DOMAIN` |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` | yes | `SMTP_PORT` defaults to 587 |
| `MAIL_FROM` | recommended | An address on a domain with SPF, DKIM and DMARC for the SMTP provider |
| `SENTRY_DSN` | no | Enables error reporting |
| `THROTTLE_LIMIT`, `AUTH_THROTTLE_LIMIT` | no | Defaults 120 and 10 per minute per IP |

`APP_URL`, `CORS_ORIGINS`, `TRUST_PROXY` and `COOKIE_SECURE` are set by
`compose.prod.yml` from `DOMAIN`.

## First-time server setup

1. **VM:** Ubuntu 24.04 LTS with Docker Engine and the Compose plugin. Create
   a non-root deploy user in the `docker` group. Sizing has not been measured
   on a server; 1 vCPU and 2 GB RAM is a starting point.
2. **Firewall:** allow 22 (admin IPs only), 80 and 443; disable SSH password
   login.
   ```bash
   ufw default deny incoming && ufw allow from <admin-ip> to any port 22 \
     && ufw allow 80 && ufw allow 443 && ufw enable
   ```
3. **DNS:** `A`/`AAAA` records for `DOMAIN` and `www.DOMAIN` pointing at the
   VM. Ports 80 and 443 must be reachable for certificate issuance.
4. **Code and secrets:**
   ```bash
   sudo mkdir -p /srv/cstimer && sudo chown deploy: /srv/cstimer
   git clone https://github.com/oiibar/CS_Timer.git /srv/cstimer && cd /srv/cstimer
   cp .env.example .env && chmod 600 .env   # then fill in the table above
   ```
5. **Start:**
   ```bash
   export COMPOSE="docker compose -f compose.yml -f compose.prod.yml"
   $COMPOSE build                 # or pull release images, see below
   $COMPOSE up -d --wait db
   $COMPOSE run --rm migrate
   $COMPOSE up -d --wait
   ./scripts/smoke-test.sh https://$DOMAIN
   ```
   Do not run the `seed` service in production: it creates demo accounts
   with a published password.
6. **Backups:** install the cron job and off-site copy from
   [`disaster-recovery.md`](disaster-recovery.md).

### Managed PostgreSQL instead

Override `DATABASE_URL` (it is built from the `POSTGRES_*` values in `compose.yml`) with the provider URL for the `api`, `migrate` and `seed`
services, set `DATABASE_SSL=true` (and `DATABASE_CA_CERT` if the provider
uses a private CA), drop the `db` dependency, and use the provider's
backups after verifying a restore.

## Releases (CI/CD)

1. Merge to `master` with CI green.
2. Tag: `git tag v1.0.0 && git push origin v1.0.0`.
3. `.github/workflows/release.yml` builds both images with
   `APP_VERSION=v1.0.0` and pushes `ghcr.io/<owner>/cstimer-api:v1.0.0` and
   `ghcr.io/<owner>/cstimer-web:v1.0.0` (plus `latest`).
4. The `deploy` job waits for approval on the `production` environment,
   then runs `scripts/deploy.sh` on the server over SSH: **pre-deploy backup,
   pull and retag images, migrate, `up -d --no-build --wait`, smoke test**,
   and records the version in `.deployed-version`.

The deploy job is skipped until the repository variable `DEPLOY_HOST` is
set. `deploy.sh` pulls from `ghcr.io/oiibar` by default; override with
`REGISTRY`.

## Rollback

Migrations are written to stay compatible with the previous release, so an
application rollback is a redeploy of the previous tag:

```bash
cd /srv/cstimer
git checkout v1.0.0
APP_VERSION=v1.0.0 DOMAIN=<domain> ./scripts/deploy.sh
```

To undo the latest migration (rare; only when the release that needs it is
gone):

```bash
$COMPOSE run --rm migrate migrate-revert
```

If data was damaged, restore the pre-deploy backup that `deploy.sh` wrote
(see `disaster-recovery.md`).

## Repository settings (manual, owner only)

These cannot be set from code and are **not configured yet**:

- **Branch protection** on `master`: require pull requests and the CI
  checks (API, Web, End-to-end, Container images, Secret scan); disallow
  force pushes.
- **Environment** `production` with required reviewers, so deploys wait for
  approval.
- **Variables:** `DEPLOY_HOST`, `DEPLOY_USER`, `DOMAIN`.
- **Secret:** `DEPLOY_SSH_KEY` (private key of the deploy user; the public
  key goes in the server's `authorized_keys`).
- **GHCR visibility:** packages pushed by Actions are private by default.
  Make `cstimer-api` and `cstimer-web` public, or give the server a read
  token (`docker login ghcr.io`) before the first deploy.
- **Security features:** Dependabot alerts and security updates, private
  vulnerability reporting, secret scanning.
