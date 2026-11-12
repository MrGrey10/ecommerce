import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePaymentAttempt1758000000001 implements MigrationInterface {
  name = 'CreatePaymentAttempt1758000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "orders"."payment_attempt" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "order_id" uuid NOT NULL REFERENCES "orders"."order" ("id") ON DELETE CASCADE,
        "provider" varchar(16) NOT NULL,
        "reference" varchar(128) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "released_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_payment_attempt" ON "orders"."payment_attempt" ("provider", "reference")`,
    );

    await queryRunner.query(
      `CREATE INDEX "idx_payment_attempt_order" ON "orders"."payment_attempt" ("order_id", "provider")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "orders"."payment_attempt"`);
  }
}
