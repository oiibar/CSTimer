# Disaster recovery

## Objectives

These are targets for the single-host deployment, not measured values. No
production environment exists yet to measure them.

| | Target | How |
|---|---|---|
| RPO (max data loss) | 24 h; less with more frequent backups | Nightly logical backup, plus one before every deploy |
| RTO (time to restore) | About 30 minutes | Fresh VM, `git clone`, `.env` from the secret store, restore script |

## What must be backed up

| Item | Where | Notes |
|---|---|---|
| PostgreSQL data | `pgdata` volume | With `scripts/backup-db.sh`, never by copying the volume of a running database |
| Secrets | server `.env` | Keep a copy in a password manager or secret store, never in Git |
| TLS certificates | `caddy_data` volume | Optional; Caddy reissues them automatically |

Code and images are reproducible from Git tags and GHCR.

## Backups

```bash
./scripts/backup-db.sh
# -> backups/cstimer-YYYYmmdd-HHMMSS.dump (pg_dump custom format, compressed)
```

The script runs `pg_dump` inside the `db` container, writes to a temporary
file and renames it only when the dump completed, checks that the archive
is readable and contains the `solves` table, and deletes dumps older than
`RETENTION_DAYS` (default 14). `backups/` is ignored by Git.

Nightly cron on the server (as the deploy user):

```cron
15 3 * * * cd /srv/cstimer && COMPOSE="docker compose -f compose.yml -f compose.prod.yml" BACKUP_DIR=/srv/cstimer/backups ./scripts/backup-db.sh >> /var/log/cstimer-backup.log 2>&1
```

**Off-site copy:** a backup on the same disk does not survive losing the
VM. Sync `backups/` to object storage after the dump, for example
`rclone copy /srv/cstimer/backups remote:cstimer-backups --max-age 48h`,
with bucket versioning and a lifecycle rule matching the retention.

Users can also export their own solves as CSV at any time; that is a
convenience for them, not part of the recovery plan.

## Restore

**Rehearsal (safe, recommended monthly):** restores into the scratch
database `cstimer_restore_check`, prints row counts and drops it.

```bash
./scripts/restore-db.sh backups/cstimer-20261110-132943.dump
```

**Real restore:** stops `api` and `web`, terminates open connections,
recreates the database from the dump and starts both again.

```bash
./scripts/restore-db.sh backups/<file>.dump --replace
./scripts/smoke-test.sh https://$DOMAIN
```

If the dump predates the current code's migrations, run
`$COMPOSE run --rm migrate` before the API starts serving.

## Full host loss

1. Provision a VM following steps 1 to 4 of [`deployment.md`](deployment.md),
   restoring `.env` from the secret store.
2. `$COMPOSE up -d --wait db`
3. Fetch the latest off-site dump and run `./scripts/restore-db.sh <dump> --replace`.
4. `$COMPOSE run --rm migrate && $COMPOSE up -d --wait`
5. Point DNS at the new VM and run `./scripts/smoke-test.sh https://$DOMAIN`.

## Verification log

| Date | Environment | Backup | Restore check | Result |
|---|---|---|---|---|
| 2026-11-10 | Local Docker Compose | `cstimer-20261110-132943.dump` (67,822 bytes) | `restore-db.sh` into the scratch database | Passed: 3 users, 657 solves, 1 migration restored; scratch database dropped |

This proves the scripts work against the local stack. It does not prove
production backups: run and record a restore rehearsal on the production
host after the first deploy, and monthly after that.
