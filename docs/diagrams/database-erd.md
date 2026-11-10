# Database ERD

Source of truth: `server/src/database/migrations/1762780000000-InitialSchema.ts`.
Details and rationale: [database.md](../database.md).

```mermaid
erDiagram
  users ||--o{ solves : "records (ON DELETE CASCADE)"
  users ||--o{ auth_tokens : "owns (ON DELETE CASCADE)"

  users {
    uuid id PK
    varchar(254) email UK "lower-case only"
    varchar(20) username "3-20 chars"
    varchar(255) password_hash "Argon2id"
    timestamptz email_verified_at "nullable"
    timestamptz created_at
    timestamptz updated_at
  }

  solves {
    uuid id PK
    uuid user_id FK
    uuid client_id "UQ (user_id, client_id)"
    varchar(8) puzzle "222..777"
    integer time_ms "1..86400000, raw"
    solve_penalty penalty "none | plus2 | dnf"
    varchar(600) scramble
    timestamptz created_at
    timestamptz updated_at
  }

  auth_tokens {
    uuid id PK
    uuid user_id FK
    auth_token_type type "refresh | email_verification | password_reset"
    char(64) token_hash UK "SHA-256"
    timestamptz expires_at
    timestamptz used_at "nullable"
    timestamptz revoked_at "nullable"
    varchar(255) user_agent "nullable"
    varchar(45) ip "nullable"
    timestamptz created_at
  }
```

Indexes: `IDX_solves_user_puzzle_created (user_id, puzzle, created_at DESC, id DESC)`,
`IDX_auth_tokens_user_type (user_id, type)`, `IDX_auth_tokens_expires (expires_at)`.
