import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateInventoryStock1755660000000 implements MigrationInterface {
  name = 'CreateInventoryStock1755660000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS "inventory"`);

    await queryRunner.query(`
      CREATE TABLE "inventory"."stock_item" (
        "sku" varchar(32) PRIMARY KEY,
        "stock_count" int NOT NULL DEFAULT 0,
        "reserved_count" int NOT NULL DEFAULT 0,
        "is_made_to_order" boolean NOT NULL DEFAULT false,
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "chk_stock_non_negative" CHECK ("stock_count" >= 0 AND "reserved_count" >= 0),
        CONSTRAINT "chk_stock_reserved_within_stock" CHECK ("reserved_count" <= "stock_count")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "inventory"."stock_item"`);
    await queryRunner.query(`DROP SCHEMA "inventory"`);
  }
}
