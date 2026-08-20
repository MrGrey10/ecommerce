import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPublishedHash1755670000000 implements MigrationInterface {
  name = 'AddPublishedHash1755670000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "content"."product" ADD "published_hash" varchar(64)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "content"."product" DROP COLUMN "published_hash"`,
    );
  }
}
