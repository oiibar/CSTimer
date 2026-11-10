# ADR 0006: Client-side random-move scrambles

- Status: Accepted
- Date: 2026-11-10

## Context

Each solve needs a scramble for the selected puzzle (2x2 to 7x7). The WCA
uses random-state scrambles for 2x2 to 4x4, which requires a solver
implementation per puzzle. The original generators only avoided repeating
the same face, so sequences like `R L R` appeared, and 2x2 used all six faces
(audit finding 20).

## Decision

- Scrambles are generated in the browser by one axis-aware random-move
  generator for every NxN cube (`client/src/features/scramble/generators.ts`).
- Within a run of moves on one axis, the same face and layer depth never
  repeats, so moves cannot cancel or merely commute (`R R`, `R L R`,
  `Rw L Rw`).
- 2x2 turns only U, R and F. Big cubes add wide turns (`Rw`) and, on 6x6 and
  7x7, numbered wide turns (`3Rw`).
- Lengths: 11, 25, 40, 60, 80 and 100 moves for 2x2 to 7x7.
- The API does not generate scrambles. It validates that a submitted scramble
  is a sequence of WCA-notation moves (`SCRAMBLE_PATTERN`, at most 600
  characters) so arbitrary text is never stored or exported.

## Consequences

- No server round-trip before a solve, and the timer works on a slow
  connection.
- Random-move scrambles are not uniformly distributed over cube states. That
  is acceptable for practice, and it is the norm in casual timers, but they
  are not competition-grade for 2x2 to 4x4.
- A random-state generator could later replace the 2x2 and 3x3 generators
  without changing the API, since the validation is structural.

## Alternatives

- **Random-state scrambles (e.g. a port of a two-phase solver).** Correct
  distribution but a large dependency and noticeable CPU per scramble on
  low-end phones.
- **Server-side generation.** Adds latency and a request per solve for no
  integrity gain, since the client controls timing anyway.
