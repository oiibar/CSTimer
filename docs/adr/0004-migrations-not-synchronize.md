# ADR 0004: Versioned migrations instead of `synchronize`

- Status: Accepted
- Date: 2026-11-10

## Context

The original API ran TypeORM with `synchronize: true` and
`dropSchema: true`. Every API restart dropped every table and deleted all
users and solves (audit finding 1). Even without `dropSchema`, `synchronize`
can drop columns when an entity changes, and it leaves no reviewable record of
schema changes.

## Decision

- `synchronize` is `false` everywhere, and `dropSchema` is never set. Both live
  in one place, `buildDataSourceOptions` in
  `server/src/database/typeorm.config.ts`, shared by the app, the migration CLI
  and the seed script.
- The schema is defined by hand-reviewed SQL migrations in
  `server/src/database/migrations`. Constraints that protect data (puzzle
  list, time range, uniqueness, foreign keys with cascade) are in the
  database, not only in DTOs.
- Production runs migrations as a separate one-off step (`migrate` service,
  `scripts/deploy.sh`), after a backup and before the new API starts.
- Applied migrations are never edited; changes ship as new migrations.

## Consequences

- Restarting or redeploying the API never touches data.
- Schema changes are visible in review and reversible with `down`.
- Developers must write a migration for every entity change; the API e2e suite
  runs against a migrated database, so a missing migration fails tests.

## Alternatives

- **`synchronize` in development only.** Rejected: the development schema
  drifts from what production runs, and the original incident shows how
  easily such flags reach production.
