# Testing

## Strategy

| Layer | Tool | Location | What it covers |
|---|---|---|---|
| Server unit | Jest | `server/src/**/*.spec.ts` | WCA statistics (mo3, aoN trimming, DNF rules, ties, incremental rolling window checked against the definition on random data), CSV quoting and formula guard, token TTL parsing, CSRF origin middleware |
| API and integration | Jest + Supertest + real PostgreSQL | `server/test/*.e2e-spec.ts` | Every endpoint through the real HTTP pipeline: validation, auth flows, refresh rotation and reuse, ownership (404 for foreign solves), idempotent solve creation, stats and trend, CSV export, rate limiting, headers, account deletion cascade |
| Migrations | Jest global setup | `server/test/global-setup.ts` | Fresh schema from migrations, then down and up again, before every API test run |
| Client unit | Vitest | `client/tests/unit` | Timer state machine (hold, false start, inspection penalties), scramble generators (valid notation, no same-axis repeats), time formatting, penalty labels, personal-best detection, API error mapping, redirect safety, auth validation |
| Client components | Vitest + Testing Library (jsdom) | `client/tests/components` | Timer display (penalties, inspection countdown, hidden time), statistics table, penalty control, keyboard timer hook (full solve, ignores typing in fields, Esc cancels) |
| End-to-end | Playwright + axe | `client/tests/e2e` | Sign up, three timed solves, +2, history, delete a solve, progress chart, delete account; public pages, redirects, 404, wrong credentials; accessibility scans |
| Load | k6 | `tests/load/session.js` | A logged-in solving session at 50 virtual users ([`performance.md`](performance.md)) |
| Smoke | shell | `scripts/smoke-test.sh` | Health, SPA fallback, auth boundary and hidden metrics after a deploy |

Tests are deterministic: random sources are injected or seeded, e-mail uses
the log transport, API suites truncate their tables, and no test calls a
third-party service.

## Running the suites

API tests need PostgreSQL on `localhost:5434` with a `cstimer_test`
database. The Compose `db` service provides the server:

```bash
docker compose up -d db
docker compose exec db psql -U cstimer -c "CREATE DATABASE cstimer_test"   # once
```

```bash
# server/
npm run format:check && npm run lint && npm run typecheck
npm test                 # unit
npm run test:e2e         # API and integration (real Postgres)
npm run test:cov:all     # unit + API with a combined coverage report

# client/
npm run format:check && npm run lint && npm run typecheck
npm test                 # unit + component
npm run test:cov         # unit + component coverage
npm run test:e2e         # Playwright; needs the stack on http://localhost:3100
PW_CHANNEL=chrome npm run test:e2e   # use the installed Chrome instead of Playwright's Chromium
```

Override the test database with `TEST_DATABASE_URL` and the Playwright target
with `E2E_BASE_URL`. The load test is described in `performance.md`.

## Results (2026-11-10, local run)

| Suite | Result |
|---|---|
| Server unit | 48 passed (4 suites) |
| Server API and integration | 54 passed (4 suites) |
| Client unit + component | 58 passed |
| Playwright | 11 passed: the journey on desktop, five smoke tests each on desktop and Pixel 7 |
| axe (WCAG 2 A and AA) | 0 serious or critical violations on landing, login, signup, timer and solves |

Combined server coverage (`npm run test:cov:all`, unit and API tests together):

| Metric | Coverage |
|---|---|
| Statements | 93.66% |
| Branches | 70% |
| Functions | 90.9% |
| Lines | 94.3% |

Client unit and component coverage is 18.52% of statements. That number is
low by design: the logic modules (timer machine, scrambles, formatting,
records) are tested directly, while pages are exercised end to end by
Playwright, which this figure does not include. There is no coverage gate.

## CI

`.github/workflows/ci.yml` runs on every push to `master` and every pull
request: format, lint, typecheck, unit tests with coverage and API tests
(Postgres service container) for the server; the same plus a production
build for the client; `npm audit --omit=dev --audit-level=high` for both;
Docker image builds with a Trivy scan; a Gitleaks secret scan; and the
Playwright suite plus the smoke script against the full Compose stack with
seed data. The k6 test is not part of CI because it needs a raised rate
limit and a quiet machine.
