# Contributing

## Workflow

1. Create a branch from `master`: `feat/<topic>`, `fix/<topic>`, `docs/<topic>`, `chore/<topic>`.
2. Commit with [Conventional Commits](https://www.conventionalcommits.org/)
   (`feat(solves): add session notes`, `fix(auth): …`).
3. Open a pull request using the template. CI must pass before merging.
4. Add an entry under **Unreleased** in `CHANGELOG.md` for user-visible changes.
5. Releases are cut by tagging `vX.Y.Z` (see `docs/deployment.md`).

## Local setup

Follow the README "Getting started" section. For day-to-day development it
is fastest to run the database in Docker and the apps on the host with hot
reload:

```bash
docker compose up -d db mailpit
cd server && cp .env.example .env   # set JWT_SECRET
npm ci && npm run migration:run && npm run seed && npm run start:dev
# new terminal
cd client && npm ci && npm run dev  # http://localhost:3100, proxies /api to :4100
```

## Quality gates

Run these before pushing; CI runs the same commands.

| | `server/` | `client/` |
|---|---|---|
| Format | `npm run format:check` | `npm run format:check` |
| Lint | `npm run lint` | `npm run lint` |
| Types | `npm run typecheck` | `npm run typecheck` |
| Tests | `npm test && npm run test:e2e` | `npm test` |
| Build | `npm run build` | `npm run build` |

End-to-end tests (`client/`, `npm run test:e2e`) need the full stack running.
See `docs/testing.md`.

## Conventions

- **Backend:** controllers stay thin; business rules live in services;
  validation in DTOs only; every new endpoint has an explicit guard and an
  API test for its authorization rules; schema changes are new migrations.
- **Frontend:** API calls go through RTK Query endpoints in `src/api/`; pure
  logic (timer state machine, scrambles, formatting) lives outside components
  and has unit tests; components are keyboard accessible and labelled; no
  `dangerouslySetInnerHTML`.
- **Statistics:** WCA rules live only in `server/src/solves/stats.ts`; the
  client displays what the API computes.
- **Security:** never commit secrets or real personal data; never log
  credentials or tokens.
- **Docs:** update `docs/api.md` for API changes and add an ADR in
  `docs/adr/` when an architectural decision changes.
