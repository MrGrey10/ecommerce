import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateOutbox1755650000000 implements MigrationInterface {
  name = 'CreateOutbox1755650000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS "system"`);

    await queryRunner.query(`
      CREATE TABLE "system"."outbox" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "event_id" uuid NOT NULL,
        "name" varchar(64) NOT NULL,
        "payload" jsonb NOT NULL,
        "attempts" int NOT NULL DEFAULT 0,
        "last_error" text,
        "next_attempt_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "sent_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "uq_outbox_event_id" UNIQUE ("event_id")
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "idx_outbox_unsent" ON "system"."outbox" ("sent_at", "next_attempt_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "system"."outbox"`);
    await queryRunner.query(`DROP SCHEMA "system"`);
  }
}
