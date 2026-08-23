import type { DataSource } from 'typeorm';
import type { MetalColor, ProductDraftInput } from '@art-mento/shared-types';
import { SaveDraftHandler } from '../src/contexts/content/application/commands/save-draft.handler';
import { PublishProductHandler } from '../src/contexts/content/application/commands/publish-product.handler';
import { TypeOrmProductRepositoryFactory } from '../src/contexts/content/infrastructure/db/product-repository.factory';
import { MediaAssetEntity } from '../src/contexts/content/infrastructure/db/media-asset.entity';

export interface PublishedProductFixture {
  productId: string;
  slug: string;
  sku: string;
  priceUah: number;
  metalColor: MetalColor;
  size: string | null;
  imageKey: string;
}

export interface DraftProductFixture {
  productId: string;
  sku: string;
}

export interface ContentFixtures {
  publishedProduct(
    overrides?: Partial<ProductDraftInput>,
  ): Promise<PublishedProductFixture>;
  draftProduct(
    overrides?: Partial<ProductDraftInput>,
  ): Promise<DraftProductFixture>;
  teardown(): Promise<void>;
}

const uniqueSuffix = () => Math.random().toString(36).slice(2, 8);
const sku = () => `AM-${uniqueSuffix().toUpperCase()}`;

export const createContentFixtures = (
  dataSource: DataSource,
): ContentFixtures => {
  const saveDraft = new SaveDraftHandler(
    dataSource,
    new TypeOrmProductRepositoryFactory(),
  );
  const publish = new PublishProductHandler(
    dataSource,
    new TypeOrmProductRepositoryFactory(),
  );

  const draftInput = async (
    overrides: Partial<ProductDraftInput>,
  ): Promise<ProductDraftInput> => {
    const asset = await dataSource.getRepository(MediaAssetEntity).save({
      key: `dev/${uniqueSuffix()}.jpg`,
      mime: 'image/jpeg',
      bytes: 100_000,
      width: 800,
      height: 800,
      checksum: 'b'.repeat(64),
      ready: true,
    });

    return {
      slug: `ring-${uniqueSuffix()}`,
      name: { uk: 'Каблучка', en: 'Ring' },
      type: 'ring',
      metal: 'gold',
      metalColors: ['white'],
      fineness: '585',
      hasAssayMark: true,
      averageWeightGrams: 2.4,
      shippingWeightGrams: 60,
      stones: [],
      images: [
        { assetId: asset.id, alt: { uk: 'Каблучка', en: 'Ring' }, order: 0 },
      ],
      variants: [
        {
          sku: sku(),
          metalColor: 'white',
          size: '17',
          priceUah: 4599000,
          order: 0,
        },
      ],
      tags: [],
      relatedProductIds: [],
      ...overrides,
    } as ProductDraftInput;
  };

  return {
    async publishedProduct(overrides = {}) {
      const input = await draftInput(overrides);
      const { id } = await saveDraft.execute({ input });
      await publish.execute({ productId: id });

      const variant = input.variants[0];
      const image = input.images[0];
      const asset = await dataSource
        .getRepository(MediaAssetEntity)
        .findOneByOrFail({ id: image.assetId });

      return {
        productId: id,
        slug: input.slug,
        sku: variant.sku,
        priceUah: variant.priceUah,
        metalColor: variant.metalColor,
        size: variant.size ?? null,
        imageKey: asset.key,
      };
    },

    async draftProduct(overrides = {}) {
      const input = await draftInput(overrides);
      const { id } = await saveDraft.execute({ input });

      return { productId: id, sku: input.variants[0].sku };
    },

    async teardown() {
      await dataSource.query('TRUNCATE content.product CASCADE');
      await dataSource.query('TRUNCATE system.outbox');
      await dataSource.query('TRUNCATE inventory.reservation');
      await dataSource.query('TRUNCATE inventory.stock_item CASCADE');
      await dataSource.query('DELETE FROM content.media_asset');
    },
  };
};
