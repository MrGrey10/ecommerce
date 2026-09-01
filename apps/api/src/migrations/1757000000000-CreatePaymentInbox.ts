import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePaymentInbox1757000000000 implements MigrationInterface {
  name = 'CreatePaymentInbox1757000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "orders"."processed_event" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "provider" varchar(16) NOT NULL,
        "event_id" varchar(128) NOT NULL,
        "order_id" uuid REFERENCES "orders"."order" ("id") ON DELETE CASCADE,
        "status" varchar(32) NOT NULL,
        "amount_uah" int NOT NULL,
        "payload" jsonb NOT NULL,
        "received_at" timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_processed_event" ON "orders"."processed_event" ("provider", "event_id")`,
    );

    await queryRunner.query(
      `CREATE INDEX "idx_processed_event_order" ON "orders"."processed_event" ("order_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "orders"."processed_event"`);
  }
}
