import { createHash } from 'node:crypto';
import type { ProductDraftInput } from '@art-mento/shared-types';
import appDataSource from '../src/database/data-source';
import { parseApiEnv } from '../src/system/config/api-env.schema';
import { S3MediaStorage } from '../src/contexts/content/infrastructure/adapters/r2/s3-media-storage.adapter';
import { MediaAssetEntity } from '../src/contexts/content/infrastructure/db/media-asset.entity';
import { CollectionEntity } from '../src/contexts/content/infrastructure/db/collection.entity';
import { ProductEntity } from '../src/contexts/content/infrastructure/db/product.entity';
import { TypeOrmProductRepository } from '../src/contexts/content/infrastructure/db/product.repository';
import { Product } from '../src/contexts/content/domain/entities/product.aggregate';
import { InventoryPublicApi } from '../src/contexts/inventory/public-api';
import { encodePng, gradient } from './lib/png';
import { lookupPhoto, readPhoto } from './lib/photos';
import { seedCollection, seedProducts, type SeedProduct } from './lib/fixtures';

const env = parseApiEnv(process.env);

const storage = new S3MediaStorage({
  bucket: env.R2_BUCKET_MEDIA,
  accountId: env.R2_ACCOUNT_ID,
  accessKeyId: env.R2_MEDIA_ACCESS_KEY_ID,
  secretAccessKey: env.R2_MEDIA_SECRET_ACCESS_KEY,
  endpoint: env.R2_ENDPOINT,
});

interface SeedImage {
  bytes: Buffer;
  mime: string;
  width: number;
  height: number;
  lqip: string;
}

const gradientImage = (seed: SeedProduct): SeedImage => {
  const [from, to] = seed.image.palette;
  const thumb = encodePng(12, 12, gradient(from, to, 12, 12));

  return {
    bytes: encodePng(1200, 1200, gradient(from, to, 1200, 1200)),
    mime: 'image/png',
    width: 1200,
    height: 1200,
    lqip: `data:image/png;base64,${thumb.toString('base64')}`,
  };
};

const imageFor = (seed: SeedProduct, photoKey: string): SeedImage => {
  const photo = lookupPhoto(photoKey);

  if (!photo) {
    return gradientImage(seed);
  }

  try {
    return {
      bytes: readPhoto(photo.file),
      mime: photo.file.endsWith('.png') ? 'image/png' : 'image/jpeg',
      width: photo.width,
      height: photo.height,
      lqip: photo.lqip,
    };
  } catch {
    console.warn(`photo ${photo.file} is missing, run media:fetch. Falling back to a gradient.`);

    return gradientImage(seed);
  }
};

const ensureAsset = async (seed: SeedProduct, photoKey: string): Promise<string> => {
  const image = imageFor(seed, photoKey);
  const checksum = createHash('sha256').update(image.bytes).digest('hex');
  const assets = appDataSource.getRepository(MediaAssetEntity);
  const existing = await assets.findOneBy({ checksum });

  if (existing) {
    return existing.id;
  }

  const presigned = await storage.presignUpload({ mime: image.mime, bytes: image.bytes.byteLength });
  const response = await fetch(presigned.url, {
    method: 'PUT',
    body: new Uint8Array(image.bytes),
    headers: { 'content-type': image.mime, 'content-length': String(image.bytes.byteLength) },
  });

  if (!response.ok) {
    throw new Error(`upload of ${presigned.key} failed with ${response.status}`);
  }

  const asset = await assets.save({
    key: presigned.key,
    mime: image.mime,
    bytes: image.bytes.byteLength,
    width: image.width,
    height: image.height,
    lqip: image.lqip,
    alt: seed.image.alt,
    checksum,
    ready: true,
  });

  return asset.id;
};

const upsertCollection = async (): Promise<string> => {
  const collections = appDataSource.getRepository(CollectionEntity);
  const existing = await collections.findOneBy({ slug: seedCollection.slug });

  const saved = await collections.save({
    ...(existing ?? {}),
    slug: seedCollection.slug,
    name: seedCollection.name,
    story: seedCollection.story,
    order: seedCollection.order,
    status: 'published' as const,
  });

  return saved.id;
};

const seedOne = async (seed: SeedProduct, collectionId: string): Promise<string> => {
  const products = appDataSource.getRepository(ProductEntity);
  const existing = await products.findOneBy({ slug: seed.product.slug });
  const photoKeys = [seed.image.photoKey, ...(seed.image.alsoPhotoKeys ?? [])];
  const assetIds = [];

  for (const photoKey of photoKeys) {
    assetIds.push(await ensureAsset(seed, photoKey));
  }

  const input: ProductDraftInput = {
    ...seed.product,
    collectionId: seed.product.slug.startsWith('silver') ? collectionId : undefined,
    images: assetIds.map((assetId, order) => ({
      assetId,
      alt: seed.image.alt,
      focal: { x: 0.5, y: 0.5 },
      order,
    })),
  } as ProductDraftInput;

  return appDataSource.transaction(async (manager) => {
    const repository = new TypeOrmProductRepository(manager);
    const product = existing ? await repository.findById(existing.id) : null;
    const aggregate = product ?? Product.draft(input);

    if (product) {
      product.update(input);
    }

    aggregate.publish();
    await repository.save(aggregate);

    const skus = aggregate.toProps().variants.map((variant) => variant.sku);
    await new InventoryPublicApi(manager).ensureStockItems({
      skus,
      isMadeToOrder: aggregate.toProps().madeToOrderDays !== undefined,
    });
    aggregate.pullEvents();

    return `${aggregate.slug} (${skus.length} variants)`;
  });
};

const stockLevels = async (): Promise<void> => {
  await appDataSource.query(
    `UPDATE inventory.stock_item
     SET stock_count = CASE WHEN is_made_to_order THEN 0 ELSE 2 + (abs(hashtext(sku)) % 6) END
     WHERE stock_count = 0`,
  );
};

const run = async (): Promise<void> => {
  await appDataSource.initialize();

  try {
    const collectionId = await upsertCollection();

    for (const seed of seedProducts) {
      const summary = await seedOne(seed, collectionId);
      process.stdout.write(`seeded ${summary}\n`);
    }

    await stockLevels();

    const [counts] = await appDataSource.query<{ products: number; variants: number; assets: number }[]>(
      `SELECT
        (SELECT count(*)::int FROM content.product WHERE status = 'published') AS products,
        (SELECT count(*)::int FROM content.product_variant) AS variants,
        (SELECT count(*)::int FROM content.media_asset) AS assets`,
    );

    process.stdout.write(
      `done: ${counts.products} published products, ${counts.variants} variants, ${counts.assets} media assets\n`,
    );
  } finally {
    await appDataSource.destroy();
  }
};

void run().catch((error: unknown) => {
  process.stderr.write(`${String(error)}\n`);
  process.exitCode = 1;
});
