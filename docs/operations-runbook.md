# Operations runbook

Commands assume the repository root on the server and
`COMPOSE="docker compose -f compose.yml -f compose.prod.yml"`. Locally use
`docker compose` and `http://localhost:3100`.

## Health and status

| Check | Command | Healthy |
|---|---|---|
| Containers | `$COMPOSE ps` | every service `Up (healthy)` |
| API liveness | `curl -s https://$DOMAIN/api/v1/health/live` | `{"status":"ok","uptime":…}` |
| API readiness (database ping, 1.5 s timeout) | `curl -s https://$DOMAIN/api/v1/health/ready` | `"database":{"status":"up"}`; 503 otherwise |
| Web (nginx) | `curl -s https://$DOMAIN/healthz` | `ok` |
| Everything | `./scripts/smoke-test.sh https://$DOMAIN` | `Smoke test passed` |
| Deployed version | `cat .deployed-version` | release tag |

Docker restarts unhealthy containers (`restart: unless-stopped` plus image
health checks). `tini` forwards SIGTERM, so Nest closes the HTTP server and
the database pool before exiting (`stop_grace_period: 20s` for the API).

## Logs

```bash
$COMPOSE logs -f api                      # pino JSON, one line per request
$COMPOSE logs api | grep '"statusCode":5' # server errors
$COMPOSE logs api | grep '<request-id>'   # one request (X-Request-Id response header)
$COMPOSE logs caddy                       # edge access log (JSON)
$COMPOSE logs web                         # nginx access and error log
```

Health and metrics requests are not logged. Authorization, cookie and
set-cookie headers are redacted, and bodies are never logged. Logs rotate at
10 MB × 5 files per container.

## Monitoring and alerting

None of the following is set up yet; it is the recommended minimum.

- **Errors:** set `SENTRY_DSN` to send unhandled 5xx exceptions (with the
  request id, without PII). Alert on new issues and error spikes.
- **Uptime:** an external monitor on `https://$DOMAIN/api/v1/health/ready`
  and `https://$DOMAIN/` every minute; alert after two consecutive failures.
- **Metrics:** `GET /metrics` on the API container (`api:4000`, Docker
  network only; Caddy and the web nginx answer 404 publicly). Run Prometheus
  on the `cstimer_default` network with target `api:4000`. Useful series:
  - `sum by (route, status) (rate(http_requests_total[5m]))`: traffic and errors
  - `histogram_quantile(0.95, sum by (le, route) (rate(http_request_duration_seconds_bucket[5m])))`: p95 latency
  - `cstimer_nodejs_eventloop_lag_p99_seconds`: event-loop stalls (the
    symptom of the statistics problem described in `performance.md`)
  - `cstimer_process_resident_memory_bytes`: memory
- **Suggested alerts:** 5xx ratio above 2% for 5 minutes; p95 above 500 ms
  for 10 minutes; event-loop lag p99 above 100 ms for 5 minutes; readiness
  failing; disk above 80%; no successful backup in 26 hours.
- **Database:** pool usage with
  `$COMPOSE exec db psql -U cstimer -c "select state, count(*) from pg_stat_activity group by state"`
  (expect at most `DATABASE_POOL_MAX`, default 10, per API instance).

## Common incidents

**Readiness 503, API unhealthy.** The database is unreachable. Check
`$COMPOSE ps db` and `$COMPOSE logs db`. On a single VM a full disk is the
usual cause (`df -h`; `docker image prune` removes old images). The API
recovers by itself once the database is back.

**API crash-loops on start.** Look for `Config validation error` in
`$COMPOSE logs api`. A required variable is missing or invalid and the
message names it (for example a `JWT_SECRET` shorter than 32 characters).

**Users suddenly logged out.** Expected after a `JWT_SECRET` change, a
password change or reset, or refresh-token reuse detection. The last one is
logged as `Refresh token reuse detected for user …` and can indicate a
stolen cookie.

**Solves "not saved" in the UI.** The client shows a retry button and keeps
the solve. Check `$COMPOSE logs api` for 5xx on `POST /api/v1/solves`.
Retrying is safe: creation is idempotent on `clientId`. A 409 means the same
`clientId` was reused for a different solve, which points to a client bug.

**429 Too Many Requests for everyone.** The API is not seeing real client
IPs. Check `TRUST_PROXY=true` on the API and that traffic enters through
Caddy, not directly.

**Slow statistics or timer page.** Check p95 by route and event-loop lag.
Statistics cost grows linearly with one user's history for one puzzle; see
the scale path in `performance.md`.

**E-mails not arriving.** `$COMPOSE logs api | grep 'Failed to send'` (the
log shows only the recipient's domain). Check SMTP credentials and
SPF/DKIM/DMARC for `MAIL_FROM`. Signup and reset still succeed when mail
fails; users can resend verification from the app.

**Certificate problems.** `$COMPOSE logs caddy | grep -i acme`. Ports 80 and
443 must be open and DNS must point at the VM. Keep the `caddy_data`
volume, or Let's Encrypt rate limits may apply on reissue.

## Routine tasks

| Task | Command |
|---|---|
| Apply migrations | `$COMPOSE run --rm migrate` |
| Revert the latest migration | `$COMPOSE run --rm migrate migrate-revert` |
| Back up now | `./scripts/backup-db.sh` |
| Rehearse a restore | `./scripts/restore-db.sh backups/<file>.dump` |
| Purge expired tokens | automatic every 6 h; manually: `$COMPOSE exec db psql -U cstimer -c "delete from auth_tokens where expires_at < now() - interval '1 day'"` |
| Rotate `JWT_SECRET` | edit `.env`, `$COMPOSE up -d api`; every user logs in again |
| Rotate the DB password | `ALTER ROLE cstimer PASSWORD '…'`, update `.env`, `$COMPOSE up -d api` |
| Update base images | merge Dependabot PRs, or rebuild with `--pull` and redeploy |
