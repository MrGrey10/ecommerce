import { QueryFailedError, type EntityManager } from 'typeorm';
import { Product } from '../../domain/entities/product.aggregate';
import type { ProductRepository } from '../../domain/repositories/product.repository';
import { DuplicateSkuError } from '../../domain/errors/duplicate-sku.error';
import { SlugTakenError } from '../../domain/errors/slug-taken.error';
import { ProductEntity } from './product.entity';
import { ProductVariantEntity } from './product-variant.entity';
import { ProductStoneEntity } from './product-stone.entity';
import { ProductImageEntity } from './product-image.entity';
import { ProductMapper } from './mappers/product.mapper';

interface DriverError {
  constraint?: string;
  detail?: string;
}

const UNIQUE_VIOLATION = '23505';

export class TypeOrmProductRepository implements ProductRepository {
  constructor(private readonly manager: EntityManager) {}

  private async appendRevisionIfChanged(product: Product): Promise<void> {
    const snapshot = JSON.stringify(product.snapshot());

    await this.manager.query(
      `INSERT INTO content.product_revision (product_id, snapshot, author_id)
       SELECT $1, $2::jsonb, NULL
       WHERE NOT EXISTS (
         SELECT 1
         FROM (
           SELECT snapshot
           FROM content.product_revision
           WHERE product_id = $1
           ORDER BY created_at DESC, id DESC
           LIMIT 1
         ) AS latest
         WHERE latest.snapshot = $2::jsonb
       )`,
      [product.id, snapshot],
    );
  }

  async save(product: Product): Promise<void> {
    try {
      await this.manager.save(ProductMapper.toEntity(product));

      await this.manager.delete(ProductVariantEntity, {
        productId: product.id,
      });
      await this.manager.delete(ProductStoneEntity, { productId: product.id });
      await this.manager.delete(ProductImageEntity, { productId: product.id });

      const variants = ProductMapper.toVariantEntities(product);
      const stones = ProductMapper.toStoneEntities(product);
      const images = ProductMapper.toImageEntities(product);

      if (variants.length > 0) {
        await this.manager.save(variants);
      }
      if (stones.length > 0) {
        await this.manager.save(stones);
      }
      if (images.length > 0) {
        await this.manager.save(images);
      }

      await this.appendRevisionIfChanged(product);
    } catch (error) {
      throw this.toDomainError(error, product);
    }
  }

  async findById(id: string): Promise<Product | null> {
    const entity = await this.manager.findOne(ProductEntity, { where: { id } });

    return entity ? this.hydrate(entity) : null;
  }

  async findBySlug(slug: string): Promise<Product | null> {
    const entity = await this.manager.findOne(ProductEntity, {
      where: { slug },
    });

    return entity ? this.hydrate(entity) : null;
  }

  async listPublishedSlugs(): Promise<string[]> {
    const rows = await this.manager.find(ProductEntity, {
      where: { status: 'published' },
      select: { slug: true },
      order: { publishedAt: 'DESC' },
    });

    return rows.map((row) => row.slug);
  }

  private async hydrate(entity: ProductEntity): Promise<Product> {
    const [variants, stones, images] = await Promise.all([
      this.manager.find(ProductVariantEntity, {
        where: { productId: entity.id },
      }),
      this.manager.find(ProductStoneEntity, {
        where: { productId: entity.id },
      }),
      this.manager.find(ProductImageEntity, {
        where: { productId: entity.id },
      }),
    ]);

    return ProductMapper.toDomain(entity, variants, stones, images);
  }

  private toDomainError(error: unknown, product: Product): unknown {
    if (!(error instanceof QueryFailedError)) {
      return error;
    }

    const driver = error.driverError as DriverError & { code?: string };

    if (driver.code !== UNIQUE_VIOLATION) {
      return error;
    }

    if (driver.constraint === 'uq_product_slug') {
      return new SlugTakenError(product.slug);
    }

    if (driver.constraint === 'uq_variant_sku') {
      const sku =
        /\(sku\)=\(([^)]+)\)/.exec(driver.detail ?? '')?.[1] ?? 'unknown';

      return new DuplicateSkuError(sku);
    }

    return error;
  }
}
