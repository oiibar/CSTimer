# ADR 0007: Server-computed WCA statistics

- Status: Accepted
- Date: 2026-11-10

## Context

The original client computed ao5 and ao12 as plain means of the first N rows
of an array it appended to in the wrong order, and counted DNFs as personal
bests (audit findings 12, 13 and 15). Statistics must follow WCA rules, be
identical on every device, and stay correct after edits and deletions.

## Decision

- Statistics are computed by the API from the stored solves, in a pure module
  (`server/src/solves/stats.ts`) with unit tests:
  - +2 adds 2000 ms; DNF ranks after every time;
  - mo3 is a plain mean, any DNF makes it DNF;
  - aoN (5, 12, 50, 100) trims ceil(5% of N) from each end; more DNFs than the
    trim count make it DNF;
  - current and best for single, mo3 and every aoN.
- `GET /solves/stats` returns them for one puzzle; `GET /solves/trend` returns
  rolling ao5 and ao12 for charts. The client refetches both after every solve
  mutation through RTK Query tag invalidation.
- Computation keeps each window sorted incrementally (binary-search insert and
  remove) instead of sorting every window from scratch.

## Consequences

- One implementation, tested once, used by the timer page, history and chart.
- Every stats request reads all of the puzzle's solves, but only `time_ms` and
  `penalty`, via the `(user_id, puzzle, created_at, id)` index.
- Measured on the development machine for 420 solves, one `computeStats` call
  took 13.49 ms with per-window sorting and 0.47 ms with the incremental
  window. Under the k6 session test the stats p95 dropped accordingly; see
  [performance.md](../performance.md). The pre-change cost blocked the event
  loop and slowed unrelated requests.
- Histories far beyond tens of thousands of solves per puzzle would warrant
  caching or materialised bests; not needed now.

## Alternatives

- **Compute in the browser.** Duplicates logic per client and needs the full
  history downloaded.
- **Store running aggregates.** Fast reads, but every edit or delete of an old
  solve invalidates them, and correctness is harder to test.
