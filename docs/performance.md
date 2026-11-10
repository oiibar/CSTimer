# Performance

All numbers below were measured on a developer laptop. They show relative
behaviour and headroom, not production capacity.

## Load test

**Script:** [`tests/load/session.js`](../tests/load/session.js). Each
iteration does what the browser does around one solve: read statistics,
the per-puzzle summary and the 12 most recent 3x3 solves of the demo account
(420 seeded 3x3 solves), read the 200-point trend in 20% of iterations,
record one solve (`POST /solves`, written to the seeded `alex` account's 5x5
list, deleted in `teardown`), then sleep 1 s.

**Conditions (2026-11-10):**

- Windows 11 laptop, Docker Desktop; the API, PostgreSQL 17.6 and the k6
  container on the same machine and Docker network (no network latency).
- One API container (NestJS 11, `DATABASE_POOL_MAX=10`).
- Ramp 0 to 25 VUs (15 s), 25 to 50 VUs (45 s), 50 to 0 (10 s): 70 s total.
- `THROTTLE_LIMIT` raised to 1,000,000 for the run, because one load
  generator is one IP and would otherwise be limited to 120 requests per
  minute by design.

```bash
THROTTLE_LIMIT=1000000 docker compose up -d --wait api
docker run --rm -i --network cstimer_default -e BASE_URL=http://api:4000 \
  grafana/k6:1.3.0 run - < tests/load/session.js
docker compose up -d --wait api   # restore normal limits
```

Thresholds: error rate under 1% and p95 under 300 ms for each endpoint.

### First run: thresholds failed

| Endpoint | Median | p95 |
|---|---|---|
| `GET /solves/stats` | 194.91 ms | 658 ms |
| `GET /solves/summary` | 199.88 ms | 657.07 ms |
| `GET /solves` (recent 12) | 130.95 ms | 331.09 ms |
| `GET /solves/trend` | 109.21 ms | 198.63 ms |
| `POST /solves` | 130.56 ms | 250.57 ms |

5,066 requests (71.5 per second), 1,204 iterations, 0% failed, p95 over all
requests 561.72 ms. Stats, summary and recent list crossed the threshold.

**Cause.** `summary` is one indexed `GROUP BY` and should be fast, so its
latency pointed at a blocked event loop rather than the database. The
statistics computation re-sorted every window: the best ao100 over n solves
sorted n − 99 windows of 100 results. Measured in isolation,
`computeStats` took **13.49 ms of CPU per call** for 420 solves, and every
other request waited behind it.

**Fix.** `rolling()` in `server/src/solves/stats.ts` now keeps each window
sorted incrementally (binary-search insert of the new result, removal of
the oldest), and the trimmed mean reads the middle of that sorted window.
The cost per window drops from a sort to a linear pass. A unit test compares
the new implementation with the plain definition on random data with DNFs
and ties for every window size. `computeStats` for the same 420 solves now
takes **0.47 ms**.

### Second run: all thresholds passed

| Endpoint | Median | p95 |
|---|---|---|
| `GET /solves/stats` | 9.4 ms | 40.13 ms |
| `GET /solves/summary` | 8.44 ms | 35.31 ms |
| `GET /solves` (recent 12) | 11.26 ms | 47.36 ms |
| `GET /solves/trend` | 12.62 ms | 45.02 ms |
| `POST /solves` | 13.39 ms | 53.09 ms |

8,319 requests (118 per second), 1,986 iterations, 0% failed. Throughput
rose because iterations no longer queue behind statistics.

## Database

The hot queries filter by user and puzzle and order by time:
`IDX_solves_user_puzzle_created (user_id, puzzle, created_at DESC, id DESC)`
serves the recent list, history pages, statistics, trend and export.
Statistics and trend select only the columns they need (`time_ms`,
`penalty`, and for the trend `id` and `created_at`). Query plans have not
been profiled at large data volumes; see "Known limits".

## Web bundle

Production build (`npm run build` in `client/`, Vite 7), gzip sizes:

| Asset | Raw | Gzip |
|---|---|---|
| `index.html` | 1.15 kB | 0.56 kB |
| CSS | 33.40 kB | 7.09 kB |
| Main JS (every page) | 486.23 kB | 155.35 kB |
| Progress page JS (lazy, includes recharts) | 361.20 kB | 102.00 kB |

An earlier build used `manualChunks` to split vendors. That pulled shared
Redux code into the chart chunk, so the browser preloaded the charts on
every page: about 257 kB gzip of JavaScript on first load. Removing
`manualChunks` and lazy-loading the Progress page brought first-load
JavaScript to the 155 kB above; the chart code loads only when the
Progress page opens.

Static assets are fingerprinted and served with
`Cache-Control: public, max-age=31536000, immutable`; `index.html` is
`no-cache`. nginx gzips text assets and Caddy adds zstd/gzip in production.

## Other measures in place

- Pagination everywhere (at most 100 per page; trend at most 1000 points).
- CSV export streams in batches, so memory stays flat for any history size.
- Connection pool with connect and statement timeouts (10 s).
- The timer uses `performance.now()` and `requestAnimationFrame`; no
  network request happens while a solve is running.

## Known limits and scale path

- Statistics are computed on each request from the user's full history for
  one puzzle. This is fast at thousands of solves (linear in the history).
  At hundreds of thousands per user, cache the aggregates per user and
  puzzle or maintain them incrementally on write.
- One API process uses one CPU core. Next step: several `api` replicas
  behind Caddy, with the rate-limit counters moved to Redis so limits are
  shared.
- The measurements above come from one laptop with everything on one
  Docker network. Repeat them on the production host before relying on them
  for capacity planning.
