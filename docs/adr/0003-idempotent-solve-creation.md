# ADR 0003: Idempotent solve creation with client-generated ids

- Status: Accepted
- Date: 2026-11-10

## Context

A solve is recorded the moment the timer stops. Networks drop, users
double-tap, and the client retries a failed save. In the original app every
retry created another row (audit finding 21), which corrupts averages.

## Decision

- The client generates a `clientId` (UUID v4) when a solve finishes. The Retry
  button resends the same payload with the same `clientId`.
- `solves` has a unique constraint `UQ_solves_user_client (user_id, client_id)`.
- `POST /solves` inserts with `ON CONFLICT DO NOTHING RETURNING id`, then
  reads the row by `(user_id, client_id)`:
  - inserted: `201 Created`;
  - already present with the same puzzle, time and scramble: `200 OK` with the
    stored solve (a replay);
  - already present with a different payload: `409 Conflict`, because that is
    a client bug, not a retry.

## Consequences

- Retries are always safe, including concurrent ones: the database decides.
- The key is scoped per user, so one user's ids can never collide with or
  reveal another's.
- Penalty is not part of the comparison, since it can legitimately change
  after creation through `PATCH`.

## Alternatives

- **`Idempotency-Key` header with a separate key store.** More general, but
  needs another table and expiry for one endpoint.
- **Client-side de-duplication only.** Does not survive a lost response.
