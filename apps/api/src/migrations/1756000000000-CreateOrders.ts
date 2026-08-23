import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateOrders1756000000000 implements MigrationInterface {
  name = 'CreateOrders1756000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS "orders"`);

    await queryRunner.query(`
      CREATE TABLE "orders"."order_number_seq" (
        "year" int PRIMARY KEY,
        "last" int NOT NULL
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "orders"."order" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "order_number" varchar(16) NOT NULL,
        "status" varchar(16) NOT NULL,
        "channel" varchar(16) NOT NULL,
        "currency" varchar(3) NOT NULL,
        "subtotal_uah" int NOT NULL,
        "shipping_uah" int NOT NULL,
        "total_uah" int NOT NULL,
        "delivery_method" varchar(32) NOT NULL,
        "delivery_address" varchar(300) NOT NULL,
        "customer_name" varchar(120) NOT NULL,
        "customer_phone" varchar(20) NOT NULL,
        "customer_email" varchar(200),
        "idempotency_key" uuid NOT NULL,
        "confirmation_token" uuid NOT NULL,
        "payment_provider" varchar(16),
        "payment_reference" varchar(64),
        "reserved_until" TIMESTAMP WITH TIME ZONE NOT NULL,
        "placed_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "chk_order_money_non_negative" CHECK (
          "subtotal_uah" >= 0 AND "shipping_uah" >= 0 AND "total_uah" >= 0
        ),
        CONSTRAINT "chk_order_total_is_sum" CHECK ("total_uah" = "subtotal_uah" + "shipping_uah")
      )
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_order_number" ON "orders"."order" ("order_number")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_order_confirmation_token" ON "orders"."order" ("confirmation_token")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_order_idempotency_key" ON "orders"."order" ("idempotency_key")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_order_sweep" ON "orders"."order" ("status", "reserved_until")`,
    );

    await queryRunner.query(`
      CREATE TABLE "orders"."order_line" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "order_id" uuid NOT NULL REFERENCES "orders"."order" ("id") ON DELETE CASCADE,
        "sku" varchar(32) NOT NULL,
        "quantity" int NOT NULL,
        "unit_price_uah" int NOT NULL,
        "line_total_uah" int NOT NULL,
        "spec_snapshot" jsonb NOT NULL,
        CONSTRAINT "chk_order_line_quantity" CHECK ("quantity" >= 1),
        CONSTRAINT "chk_order_line_money" CHECK (
          "unit_price_uah" >= 0 AND "line_total_uah" = "unit_price_uah" * "quantity"
        )
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "idx_order_line_order" ON "orders"."order_line" ("order_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "orders"."order_event" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "order_id" uuid NOT NULL REFERENCES "orders"."order" ("id") ON DELETE CASCADE,
        "from_status" varchar(16),
        "to_status" varchar(16) NOT NULL,
        "actor" varchar(32) NOT NULL,
        "reason" varchar(200),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "idx_order_event_order" ON "orders"."order_event" ("order_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "inventory"."reservation" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "order_id" uuid NOT NULL,
        "sku" varchar(32) NOT NULL REFERENCES "inventory"."stock_item" ("sku"),
        "quantity" int NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "chk_reservation_quantity" CHECK ("quantity" >= 1)
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "idx_reservation_order" ON "inventory"."reservation" ("order_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_reservation_order_sku" ON "inventory"."reservation" ("order_id", "sku")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "inventory"."reservation"`);
    await queryRunner.query(`DROP TABLE "orders"."order_event"`);
    await queryRunner.query(`DROP TABLE "orders"."order_line"`);
    await queryRunner.query(`DROP TABLE "orders"."order"`);
    await queryRunner.query(`DROP TABLE "orders"."order_number_seq"`);
    await queryRunner.query(`DROP SCHEMA "orders"`);
  }
}
