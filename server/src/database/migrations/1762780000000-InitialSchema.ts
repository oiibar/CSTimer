import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1762780000000 implements MigrationInterface {
  name = 'InitialSchema1762780000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);

    await queryRunner.query(`
      CREATE TABLE "users" (
        "id"                uuid NOT NULL DEFAULT gen_random_uuid(),
        "email"             varchar(254) NOT NULL,
        "username"          varchar(20) NOT NULL,
        "password_hash"     varchar(255) NOT NULL,
        "email_verified_at" timestamptz NULL,
        "created_at"        timestamptz NOT NULL DEFAULT now(),
        "updated_at"        timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_users" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_users_email" UNIQUE ("email"),
        CONSTRAINT "CHK_users_email_lowercase" CHECK ("email" = lower("email")),
        CONSTRAINT "CHK_users_username_length" CHECK (char_length("username") BETWEEN 3 AND 20)
      )
    `);

    await queryRunner.query(`CREATE TYPE "solve_penalty" AS ENUM ('none', 'plus2', 'dnf')`);

    await queryRunner.query(`
      CREATE TABLE "solves" (
        "id"         uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id"    uuid NOT NULL,
        "client_id"  uuid NOT NULL,
        "puzzle"     varchar(8) NOT NULL,
        "time_ms"    integer NOT NULL,
        "penalty"    "solve_penalty" NOT NULL DEFAULT 'none',
        "scramble"   varchar(600) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_solves" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_solves_user_client" UNIQUE ("user_id", "client_id"),
        CONSTRAINT "CHK_solves_puzzle" CHECK ("puzzle" IN ('222', '333', '444', '555', '666', '777')),
        CONSTRAINT "CHK_solves_time_range" CHECK ("time_ms" > 0 AND "time_ms" <= 86400000),
        CONSTRAINT "FK_solves_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    // Every read is "this user's solves for one puzzle, newest first" (list,
    // stats, trend, export). The id makes the order total for stable paging.
    await queryRunner.query(
      `CREATE INDEX "IDX_solves_user_puzzle_created" ON "solves" ("user_id", "puzzle", "created_at" DESC, "id" DESC)`,
    );

    await queryRunner.query(`
      CREATE TYPE "auth_token_type" AS ENUM ('refresh', 'email_verification', 'password_reset')
    `);

    await queryRunner.query(`
      CREATE TABLE "auth_tokens" (
        "id"         uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id"    uuid NOT NULL,
        "type"       "auth_token_type" NOT NULL,
        "token_hash" char(64) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "used_at"    timestamptz NULL,
        "revoked_at" timestamptz NULL,
        "user_agent" varchar(255) NULL,
        "ip"         varchar(45) NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_auth_tokens" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_auth_tokens_hash" UNIQUE ("token_hash"),
        CONSTRAINT "FK_auth_tokens_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "IDX_auth_tokens_user_type" ON "auth_tokens" ("user_id", "type")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_auth_tokens_expires" ON "auth_tokens" ("expires_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "auth_tokens"`);
    await queryRunner.query(`DROP TYPE "auth_token_type"`);
    await queryRunner.query(`DROP TABLE "solves"`);
    await queryRunner.query(`DROP TYPE "solve_penalty"`);
    await queryRunner.query(`DROP TABLE "users"`);
  }
}
