import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePaymentException1758000000000 implements MigrationInterface {
  name = 'CreatePaymentException1758000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "orders"."payment_exception" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "provider" varchar(16) NOT NULL,
        "event_id" varchar(128) NOT NULL,
        "order_id" uuid REFERENCES "orders"."order" ("id") ON DELETE SET NULL,
        "reference" varchar(128) NOT NULL,
        "amount_uah" int NOT NULL,
        "currency" varchar(8) NOT NULL,
        "reason" varchar(32) NOT NULL CHECK ("reason" IN ('order_not_pending', 'amount_mismatch', 'order_unknown')),
        "payload" jsonb NOT NULL,
        "recorded_at" timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_payment_exception" ON "orders"."payment_exception" ("provider", "event_id")`,
    );

    await queryRunner.query(
      `CREATE INDEX "idx_payment_exception_recorded" ON "orders"."payment_exception" ("recorded_at" DESC)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "orders"."payment_exception"`);
  }
}
