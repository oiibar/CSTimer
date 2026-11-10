# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0] - 2026-11-10

Complete rework of the original prototype. See `docs/audit-2026-11.md` for
the 37 problems found and how each was resolved.

### Added

- Optional WCA inspection (15 s, automatic +2 and DNF), touch and pointer
  support, hide-time-while-solving, focus mode and Esc to cancel.
- Statistics computed on the server with WCA rules: single, mo3, ao5, ao12,
  ao50 and ao100, current and best, plus a personal-best toast.
- Axis-aware random-move scrambles for 2x2 to 7x7.
- Idempotent solve creation with a client-generated ID, so retries never
  create duplicates. A failed save shows a retry button.
- Progress page with rolling ao5 and ao12 for the last 50 to 1000 solves.
- Paginated solve history with a details dialog, penalty changes, delete one
  or all, and streamed CSV export guarded against formula injection.
- E-mail verification, password reset, password change, "log out
  everywhere" and account deletion.
- Accessible UI primitives, toasts in a live region, skeletons and empty
  states, dark and light themes, 404 and error pages, SEO metadata, sitemap.
- OpenAPI documentation at `/api/docs`, health and readiness probes,
  Prometheus metrics, structured JSON logs with request IDs, optional Sentry.
- Docker images, a Compose stack, production overrides with Caddy, backup,
  restore, deploy and smoke-test scripts.
- Unit, API, component, Playwright with axe, and k6 load tests. CI and
  release workflows, Dependabot, issue and pull request templates.
- Architecture, API, database, security, testing, performance, deployment,
  runbook and disaster-recovery docs, diagrams and ADRs.

### Changed

- The API moved to `/api/v1` with one error format. Solves are scoped to
  their owner on every query, and other users' solves return 404.
- Sessions use HttpOnly cookies with a 15-minute access token and rotating
  refresh tokens instead of a JWT in `localStorage`.
- Times are stored as integer milliseconds. Penalties are one enum on the
  solve, and the raw time is never rewritten.
- The web client calls the API on its own origin instead of a hard-coded host.
- Statistics windows are computed incrementally, which cut the stats
  endpoint's p95 under load from 658 ms to 40 ms (`docs/performance.md`).
- The charts library loads only on the Progress page, which reduced
  first-load JavaScript.

### Fixed

- Every API restart dropped the whole database (`dropSchema: true`). The
  schema is now owned by versioned migrations.
- Any user could read, edit or delete anyone's solves, and unauthenticated
  endpoints listed users with password hashes and deleted accounts.
- Password hashes leaked through an eager relation in normal responses.
- Averages were plain means, and DNFs counted as personal bests.
- The timer used the wall clock, leaked a hold timeout, and started when
  typing a space in form fields.

### Removed

- The unauthenticated `GET /user` and `DELETE /user/:id` endpoints.
- Placeholder social login buttons, dead links and unused code.
- `vercel.json`, the committed CA certificate and the old `previews/` images.
