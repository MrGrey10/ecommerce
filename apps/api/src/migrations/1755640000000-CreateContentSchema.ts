import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateContentSchema1755640000000 implements MigrationInterface {
  name = 'CreateContentSchema1755640000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS "content"`);
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);

    await queryRunner.query(`
      CREATE TABLE "content"."media_asset" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "key" varchar NOT NULL,
        "mime" varchar NOT NULL,
        "width" int,
        "height" int,
        "bytes" int NOT NULL,
        "lqip" text,
        "alt" jsonb,
        "checksum" varchar(64) NOT NULL,
        "ready" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "uq_media_asset_key" UNIQUE ("key"),
        CONSTRAINT "chk_media_asset_bytes" CHECK ("bytes" > 0)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "content"."collection" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "slug" varchar NOT NULL,
        "name" jsonb NOT NULL,
        "story" jsonb,
        "hero_asset_id" uuid REFERENCES "content"."media_asset"("id") ON DELETE RESTRICT,
        "order" int NOT NULL DEFAULT 0,
        "status" varchar(16) NOT NULL DEFAULT 'draft',
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "uq_collection_slug" UNIQUE ("slug"),
        CONSTRAINT "chk_collection_status" CHECK ("status" IN ('draft','published','archived'))
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "content"."product" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "slug" varchar NOT NULL,
        "status" varchar(16) NOT NULL DEFAULT 'draft',
        "name" jsonb NOT NULL,
        "description" jsonb,
        "about_collection" jsonb,
        "care_notes" jsonb,
        "type" varchar(24) NOT NULL,
        "subtype" varchar(40),
        "collection_id" uuid REFERENCES "content"."collection"("id") ON DELETE SET NULL,
        "gender" varchar(12),
        "metal" varchar(8) NOT NULL,
        "metal_colors" varchar(8) array NOT NULL,
        "fineness" varchar(4) NOT NULL,
        "coating" varchar(16),
        "has_assay_mark" boolean NOT NULL DEFAULT true,
        "average_weight_grams" numeric(8,2) NOT NULL,
        "dimensions_mm" jsonb,
        "shipping_weight_grams" numeric(8,2) NOT NULL,
        "engraving" jsonb,
        "made_to_order_days" int,
        "tags" varchar(20) array NOT NULL DEFAULT '{}',
        "seo" jsonb,
        "related_product_ids" uuid array NOT NULL DEFAULT '{}',
        "published_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "uq_product_slug" UNIQUE ("slug"),
        CONSTRAINT "chk_product_status" CHECK ("status" IN ('draft','published','archived')),
        CONSTRAINT "chk_product_metal" CHECK ("metal" IN ('gold','silver')),
        CONSTRAINT "chk_product_fineness" CHECK ("fineness" IN ('585','750','925')),
        CONSTRAINT "chk_product_metal_colors" CHECK (array_length("metal_colors", 1) >= 1),
        CONSTRAINT "chk_product_weights" CHECK ("average_weight_grams" > 0 AND "shipping_weight_grams" > 0),
        CONSTRAINT "chk_product_published_has_date"
          CHECK ("status" <> 'published' OR "published_at" IS NOT NULL)
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_product_status_published_at" ON "content"."product" ("status", "published_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE "content"."product_variant" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "product_id" uuid NOT NULL REFERENCES "content"."product"("id") ON DELETE CASCADE,
        "sku" varchar(32) NOT NULL,
        "metal_color" varchar(8) NOT NULL,
        "size" varchar(12),
        "carat_total" numeric(6,3),
        "price_uah" int NOT NULL,
        "compare_at_price_uah" int,
        "weight_grams" numeric(8,2),
        "order" int NOT NULL DEFAULT 0,
        CONSTRAINT "uq_variant_sku" UNIQUE ("sku"),
        CONSTRAINT "chk_variant_price" CHECK ("price_uah" > 0),
        CONSTRAINT "chk_variant_compare_price"
          CHECK ("compare_at_price_uah" IS NULL OR "compare_at_price_uah" > "price_uah"),
        CONSTRAINT "chk_variant_metal_color" CHECK ("metal_color" IN ('white','yellow','red'))
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_variant_product" ON "content"."product_variant" ("product_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "content"."product_stone" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "product_id" uuid NOT NULL REFERENCES "content"."product"("id") ON DELETE CASCADE,
        "kind" varchar(16) NOT NULL,
        "color" varchar(40),
        "carat_total" numeric(6,3),
        "count" int,
        "cut" varchar(40),
        "origin" varchar(12),
        "certificate" jsonb,
        "order" int NOT NULL DEFAULT 0,
        CONSTRAINT "chk_stone_count" CHECK ("count" IS NULL OR "count" > 0)
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_stone_product" ON "content"."product_stone" ("product_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "content"."product_image" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "product_id" uuid NOT NULL REFERENCES "content"."product"("id") ON DELETE CASCADE,
        "asset_id" uuid NOT NULL REFERENCES "content"."media_asset"("id") ON DELETE RESTRICT,
        "alt" jsonb NOT NULL,
        "focal" jsonb,
        "order" int NOT NULL,
        CONSTRAINT "uq_product_image_order" UNIQUE ("product_id", "order")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_image_product" ON "content"."product_image" ("product_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "content"."product_revision" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "product_id" uuid NOT NULL REFERENCES "content"."product"("id") ON DELETE CASCADE,
        "snapshot" jsonb NOT NULL,
        "author_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_revision_product_created" ON "content"."product_revision" ("product_id", "created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "content"."product_revision"`);
    await queryRunner.query(`DROP TABLE "content"."product_image"`);
    await queryRunner.query(`DROP TABLE "content"."product_stone"`);
    await queryRunner.query(`DROP TABLE "content"."product_variant"`);
    await queryRunner.query(`DROP TABLE "content"."product"`);
    await queryRunner.query(`DROP TABLE "content"."collection"`);
    await queryRunner.query(`DROP TABLE "content"."media_asset"`);
    await queryRunner.query(`DROP SCHEMA "content"`);
  }
}
