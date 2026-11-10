# ADR 0001: Modular monolith on the existing NestJS + React stack

- Status: Accepted
- Date: 2026-11-10

## Context

The original CS Timer used NestJS, TypeORM and PostgreSQL on the server and
React with Redux Toolkit and Vite on the client. The rework had to fix data
loss, authorization and statistics bugs ([audit](../audit-2026-11.md)) and
make the app production-ready. The product has one role, three tables and
small expected traffic.

## Decision

Keep the stack. Run one API process and one static web container. Organise
the API as NestJS feature modules (`auth`, `users`, `solves`, `mail`,
`health`, `metrics`, plus `config`, `database`, `common`) and the client as
feature folders (`timer`, `scramble`, `solves`, `stats`, `auth`) over shared
`api`, `components` and `lib`.

## Consequences

- One deployable per tier and one database. Local setup is one
  `docker compose up`.
- Modules talk through services only; no module reads another module's
  repository. That keeps a later split possible.
- Scaling is vertical first, then more API replicas behind Caddy. Rate
  limiting and the token-cleanup timer are per process today and would need a
  shared store or leader election with several replicas.

## Alternatives

- **Rewrite in another stack.** Rejected: the stack was not the problem, and a
  rewrite throws away working domain code.
- **Separate services for auth and solves.** Rejected: network hops, two
  deployables and distributed failure modes with no benefit at this size.
