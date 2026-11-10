# Product requirements

## Overview

CS Timer is a speedcubing timer for the web. A cuber reads a scramble,
holds the space bar (or touches the screen), releases to start, and stops on
the next press. Every solve is saved to the account, and the app shows the
statistics cubers actually use: single, mo3, ao5, ao12, ao50 and ao100, both
current and best, computed by the WCA rules.

The scope comes from the original repository (timer, scrambles per puzzle,
solve list with +2 and DNF, statistics, chart, account). Version 1.0 makes
that scope correct and safe (see [`audit-2026-11.md`](audit-2026-11.md)) and
adds the account lifecycle a multi-user product needs.

## Problem

Existing timers either keep everything in one browser's local storage (lost
when the browser is cleared, not shared between phone and laptop) or get the
statistics subtly wrong. The original CS Timer did both: averages were plain
means, DNFs counted as personal bests, and the database was wiped on every
restart.

## Target users

- **Speedcubers practising daily** who want correct averages and a history
  that survives device changes.
- **Beginners** who want a simple timer with valid scrambles and an honest
  view of their progress.

## Roles and permissions

One role, *user*, plus anonymous visitors. All data is private to its owner.

| Action | Visitor | User |
|---|---|---|
| Landing page, sign up, log in, password reset | ✓ | ✓ |
| Use the timer and save solves | – | own only |
| List, edit penalty, delete, export solves | – | own only |
| Statistics and progress chart | – | own only |
| Manage account (username, password, sessions, deletion) | – | own only |

## Functional requirements

1. **Accounts:** sign up with e-mail, username and password; log in and out;
   log out everywhere; e-mail verification; password reset by e-mail; change
   username and password; delete the account and every solve.
2. **Timer:** hold-to-arm (300 ms) and release to start; any key or touch
   stops; Esc cancels a running solve. Keyboard and touch/pointer input.
   Optional WCA inspection of 15 s with automatic +2 (15 to 17 s) and DNF
   (over 17 s). Optional "hide time while solving". Interface chrome hides
   while timing (focus mode). Events from form fields and open dialogs are
   ignored.
3. **Puzzles and scrambles:** 2x2 to 7x7. Axis-aware random-move scrambles
   (2x2 uses U, R, F only; big cubes use wide moves); a new scramble after
   every solve or on request.
4. **Solves:** each solve stores the raw time in milliseconds, a penalty
   (`none`, `plus2`, `dnf`), the scramble and the puzzle. Saving is
   idempotent through a client-generated id, so retries never duplicate a
   solve. The penalty can be changed afterwards; the raw time never changes.
5. **Statistics:** count, DNF count, mean of finished solves, and current and
   best single, mo3, ao5, ao12, ao50, ao100 per puzzle. A notice and
   highlighting when a solve sets a new personal best.
6. **History:** paginated list per puzzle, newest first, with a details
   dialog (scramble, penalty, delete); delete all solves of a puzzle after
   confirmation; CSV export per puzzle.
7. **Progress:** chart of the last 50, 100, 200, 500 or 1000 solves with
   rolling ao5 and ao12; DNFs leave gaps.

## Non-functional requirements

- **Correctness:** statistics follow WCA Regulations article 9 and are unit
  tested, including DNF and tie edge cases.
- **Security:** ownership enforced by the API on every solve operation;
  no secrets in the repository; see [`security.md`](security.md).
- **Accessibility:** WCAG 2.1 AA intent: semantic HTML, labelled controls,
  keyboard operation, visible focus, live region announcing the finished
  time; automated axe checks in the Playwright suite.
- **Performance:** p95 API latency under 300 ms for the solve-session
  endpoints at 50 concurrent virtual users on one API instance (measured in
  [`performance.md`](performance.md)).
- **Reliability:** health and readiness probes, graceful shutdown,
  migrations as an explicit deploy step, tested backup and restore.
- **Portability:** runs with Docker Compose; no paid service needed locally.

## User stories and acceptance criteria

**US1: Time a solve.** As a cuber I want to start and stop the timer without
looking at the screen.
- Releasing before the 300 ms hold is a false start and does nothing.
- The stopping press does not start a new hold or inspection.
- The solve is saved, the list and statistics update, and a new scramble appears.

**US2: Inspection.** As a competitor I want to practise with WCA inspection.
- Starting after 15 s adds +2; after 17 s the solve is a DNF.

**US3: Fix a penalty.** As a cuber I want to mark a solve +2 or DNF afterwards.
- The label shows `14.34+` or `DNF(12.34)`; the raw time is kept.
- Statistics recompute immediately.

**US4: Trust my averages.** As a cuber I want averages I can compare with
competition results.
- aoN drops the best and worst ceil(5% of N) results; more DNFs than that
  makes the average a DNF.
- A DNF is never a best single.

**US5: Keep my data.** As a user I want my history to be mine.
- Another user's solve ids answer 404 for read, edit and delete.
- CSV export contains only my solves and is safe to open in a spreadsheet.
- Deleting my account deletes all my solves.

**US6: Recover access.** As a user who forgot my password I want to reset it.
- The request form answers the same way for unknown e-mails.
- The link works once and expires after one hour; resetting signs out every session.

## Non-goals

Out of scope for 1.0: random-state scrambles (an official scrambler such as
TNoodle), non-cube events (Pyraminx, Megaminx, Square-1, blindfolded),
Bluetooth timers or smart cubes, multiple sessions per puzzle, social
features and leaderboards, offline mode, native apps, admin back office.

## Success criteria

- Every statistic matches a hand-checked expectation in the unit tests.
- No solve is lost or duplicated across restarts and retried requests (API
  tests cover idempotent creation; migrations never drop data).
- The full journey (sign up, time, penalty, history, progress, delete
  account) passes in Playwright on every CI run.
- The load-test thresholds in `performance.md` pass.

## Data stored

| Data | Purpose | Retention |
|---|---|---|
| E-mail, username, Argon2id password hash, verification timestamp | Authentication and recovery | Until the account is deleted |
| Solves (puzzle, raw time, penalty, scramble, client id, timestamps) | Core product data | Until deleted by the user or with the account |
| Hashed refresh, verification and reset tokens with user agent and IP | Sessions and abuse investigation | Purged 24 h after expiry; deleted with the account |

No analytics, tracking cookies or third-party scripts are used.

## Expected scale

Portfolio and small-community scale: hundreds to low thousands of users, each
with up to tens of thousands of solves. One API instance and one PostgreSQL
database are sized for this; limits and the scale path are in
`performance.md`.
