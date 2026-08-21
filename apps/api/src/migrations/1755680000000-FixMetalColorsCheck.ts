import { MigrationInterface, QueryRunner } from 'typeorm';

export class FixMetalColorsCheck1755680000000 implements MigrationInterface {
  name = 'FixMetalColorsCheck1755680000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "content"."product" DROP CONSTRAINT "chk_product_metal_colors"',
    );
    await queryRunner.query(
      'ALTER TABLE "content"."product" ADD CONSTRAINT "chk_product_metal_colors" CHECK (cardinality("metal_colors") >= 1)',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "content"."product" DROP CONSTRAINT "chk_product_metal_colors"',
    );
    await queryRunner.query(
      'ALTER TABLE "content"."product" ADD CONSTRAINT "chk_product_metal_colors" CHECK (array_length("metal_colors", 1) >= 1)',
    );
  }
}
