import type { ProductDraftInput } from '@art-mento/shared-types';
import appDataSource from '../src/database/data-source';
import { SaveDraftHandler } from '../src/contexts/content/application/commands/save-draft.handler';
import { TypeOrmProductRepositoryFactory } from '../src/contexts/content/infrastructure/db/product-repository.factory';
import { PublishProductHandler } from '../src/contexts/content/application/commands/publish-product.handler';
import { InventoryPublicApi } from '../src/contexts/inventory/public-api';
import { MediaAssetEntity } from '../src/contexts/content/infrastructure/db/media-asset.entity';
import { EmptyVariantListError } from '../src/contexts/content/domain/errors/empty-variant-list.error';

describe('publishing content', () => {
  let assetId: string;
  let saveDraft: SaveDraftHandler;
  let publish: PublishProductHandler;
  let inventory: InventoryPublicApi;
  const repositories = new TypeOrmProductRepositoryFactory();

  const uniqueSuffix = () => Math.random().toString(36).slice(2, 8);
  const sku = () => `AM-${uniqueSuffix().toUpperCase()}`;

  const query = async <T = unknown>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> => await appDataSource.query(sql, params);

  const input = (over: Partial<ProductDraftInput> = {}): ProductDraftInput =>
    ({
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
      images: [{ assetId, alt: { uk: 'Каблучка', en: 'Ring' }, order: 0 }],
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
      ...over,
    }) as ProductDraftInput;

  const stockRows = (skus: string[]) =>
    query<{
      sku: string;
      stock_count: number;
      reserved_count: number;
      is_made_to_order: boolean;
    }>(
      'SELECT sku, stock_count, reserved_count, is_made_to_order FROM inventory.stock_item WHERE sku = ANY($1)',
      [skus],
    );

  const outboxRows = (productId: string) =>
    query<{ name: string; payload: { skus: string[] } }>(
      "SELECT name, payload FROM system.outbox WHERE payload->>'productId' = $1",
      [productId],
    );

  beforeAll(async () => {
    await appDataSource.initialize();
    saveDraft = new SaveDraftHandler(appDataSource, repositories);
    publish = new PublishProductHandler(appDataSource, repositories);
    inventory = new InventoryPublicApi(appDataSource.manager);

    const asset = await appDataSource.getRepository(MediaAssetEntity).save({
      key: `dev/${uniqueSuffix()}.jpg`,
      mime: 'image/jpeg',
      bytes: 100_000,
      width: 800,
      height: 800,
      checksum: 'b'.repeat(64),
      ready: true,
    });
    assetId = asset.id;
  });

  afterAll(async () => {
    await query('TRUNCATE content.product CASCADE');
    await query('TRUNCATE system.outbox');
    await query('TRUNCATE inventory.reservation');
    await query('TRUNCATE inventory.stock_item CASCADE');
    await query('DELETE FROM content.media_asset');
    await appDataSource.destroy();
  });

  it('drops the stock row of a variant an editor removed', async () => {
    const kept = sku();
    const dropped = sku();
    const draft = input({
      variants: [
        {
          sku: kept,
          metalColor: 'white',
          size: '17',
          priceUah: 4599000,
          order: 0,
        },
        {
          sku: dropped,
          metalColor: 'white',
          size: '18',
          priceUah: 4599000,
          order: 1,
        },
      ],
    } as Partial<ProductDraftInput>);
    const { id } = await saveDraft.execute({ input: draft });
    await publish.execute({ productId: id });

    await saveDraft.execute({
      productId: id,
      input: {
        ...draft,
        variants: [
          {
            sku: kept,
            metalColor: 'white',
            size: '17',
            priceUah: 4599000,
            order: 0,
          },
        ],
      } as ProductDraftInput,
    });

    const rows = await stockRows([kept, dropped]);
    expect(rows.map((row) => row.sku)).toEqual([kept]);
  });

  it('gives a re-added sku a fresh count, never the count it had before', async () => {
    const recycled = sku();
    const draft = input({
      variants: [
        {
          sku: recycled,
          metalColor: 'white',
          size: '17',
          priceUah: 4599000,
          order: 0,
        },
        {
          sku: sku(),
          metalColor: 'white',
          size: '18',
          priceUah: 4599000,
          order: 1,
        },
      ],
    } as Partial<ProductDraftInput>);
    const { id } = await saveDraft.execute({ input: draft });
    await publish.execute({ productId: id });
    await query(
      'UPDATE inventory.stock_item SET stock_count = 5 WHERE sku = $1',
      [recycled],
    );

    const withoutRecycled = {
      ...draft,
      variants: draft.variants.filter((variant) => variant.sku !== recycled),
    } as ProductDraftInput;
    await saveDraft.execute({ productId: id, input: withoutRecycled });
    await saveDraft.execute({ productId: id, input: draft });
    await publish.execute({ productId: id });

    const [row] = await stockRows([recycled]);
    expect(row.stock_count).toBe(0);
  });

  it('refuses a product with no metal colour, even from raw sql', async () => {
    await expect(
      query(
        `INSERT INTO content.product
           (slug, status, name, type, metal, metal_colors, fineness, has_assay_mark,
            average_weight_grams, shipping_weight_grams, tags, related_product_ids)
         VALUES ($1, 'draft', '{"uk":"a","en":"a"}', 'ring', 'gold', '{}', '585', true,
                 2.4, 60, '{}', '{}')`,
        [`ring-${uniqueSuffix()}`],
      ),
    ).rejects.toThrow();
  });

  it('creates a stock item per sku, at zero, when a product goes live', async () => {
    const draft = input();
    const { id } = await saveDraft.execute({ input: draft });

    await publish.execute({ productId: id });

    const rows = await stockRows(draft.variants.map((variant) => variant.sku));

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      stock_count: 0,
      reserved_count: 0,
      is_made_to_order: false,
    });
  });

  it('marks made-to-order products so the storefront shows days instead of stock', async () => {
    const draft = input({ madeToOrderDays: 14 });
    const { id } = await saveDraft.execute({ input: draft });

    await publish.execute({ productId: id });

    const [row] = await stockRows([draft.variants[0].sku]);

    expect(row.is_made_to_order).toBe(true);
  });

  it('writes exactly one outbox row carrying every sku', async () => {
    const first = sku();
    const second = sku();
    const draft = input({
      metalColors: ['white', 'yellow'],
      variants: [
        {
          sku: first,
          metalColor: 'white',
          size: '17',
          priceUah: 4599000,
          order: 0,
        },
        {
          sku: second,
          metalColor: 'yellow',
          size: '18',
          priceUah: 4799000,
          order: 1,
        },
      ],
    });
    const { id } = await saveDraft.execute({ input: draft });

    await publish.execute({ productId: id });

    const rows = await outboxRows(id);

    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('content.published');
    expect(rows[0].payload.skus).toEqual([first, second]);
  });

  it('leaves a real stock count alone when the product is published again', async () => {
    const draft = input();
    const { id } = await saveDraft.execute({ input: draft });
    await publish.execute({ productId: id });

    await query(
      'UPDATE inventory.stock_item SET stock_count = 3 WHERE sku = $1',
      [draft.variants[0].sku],
    );
    await saveDraft.execute({
      productId: id,
      input: { ...draft, tags: ['new'] },
    });
    await publish.execute({ productId: id });

    const rows = await stockRows([draft.variants[0].sku]);

    expect(rows).toHaveLength(1);
    expect(rows[0].stock_count).toBe(3);
  });

  it('adds a stock item for a variant introduced after the first publish', async () => {
    const draft = input();
    const { id } = await saveDraft.execute({ input: draft });
    await publish.execute({ productId: id });

    const added = sku();
    await saveDraft.execute({
      productId: id,
      input: {
        ...draft,
        metalColors: ['white', 'yellow'],
        variants: [
          ...draft.variants,
          {
            sku: added,
            metalColor: 'yellow',
            size: '18',
            priceUah: 4799000,
            order: 1,
          },
        ],
      },
    });
    await publish.execute({ productId: id });

    const rows = await stockRows([draft.variants[0].sku, added]);

    expect(rows).toHaveLength(2);
  });

  it('is idempotent: publishing an unchanged product adds no outbox row and no stock row', async () => {
    const draft = input();
    const { id } = await saveDraft.execute({ input: draft });
    await publish.execute({ productId: id });

    await publish.execute({ productId: id });

    expect(await outboxRows(id)).toHaveLength(1);
    expect(
      await stockRows(draft.variants[0] ? [draft.variants[0].sku] : []),
    ).toHaveLength(1);
  });

  it('raises a new publish event after an edit to a live product, so the storefront is purged', async () => {
    const draft = input();
    const { id } = await saveDraft.execute({ input: draft });
    await publish.execute({ productId: id });

    await saveDraft.execute({
      productId: id,
      input: { ...draft, tags: ['bestseller'] },
    });
    await publish.execute({ productId: id });

    expect(await outboxRows(id)).toHaveLength(2);
  });

  it('adds no event when a live product is republished with no change at all', async () => {
    const draft = input();
    const { id } = await saveDraft.execute({ input: draft });
    await publish.execute({ productId: id });

    await saveDraft.execute({ productId: id, input: draft });
    await publish.execute({ productId: id });

    expect(await outboxRows(id)).toHaveLength(1);
  });

  it('refuses to publish a draft with no variants and leaves it a draft', async () => {
    const draft = input({ variants: [] });
    const { id } = await saveDraft.execute({ input: draft });

    await expect(publish.execute({ productId: id })).rejects.toBeInstanceOf(
      EmptyVariantListError,
    );

    const [row] = await query<{ status: string }>(
      'SELECT status FROM content.product WHERE id = $1',
      [id],
    );

    expect(row.status).toBe('draft');
  });

  it('persists nothing when the transaction fails after the stock items are created', async () => {
    const draft = input();
    const { id } = await saveDraft.execute({ input: draft });
    const failing = new PublishProductHandler(appDataSource, {
      forScope: (manager) => {
        const repository = repositories.forScope(manager);

        return {
          ...repository,
          findById: (productId: string) => repository.findById(productId),
          save: async (product) => {
            await repository.save(product);

            throw new Error('disk caught fire');
          },
          findBySlug: (slug: string) => repository.findBySlug(slug),
          listPublishedSlugs: () => repository.listPublishedSlugs(),
        };
      },
    });

    await expect(failing.execute({ productId: id })).rejects.toThrow(
      'disk caught fire',
    );

    const [row] = await query<{ status: string }>(
      'SELECT status FROM content.product WHERE id = $1',
      [id],
    );

    expect(row.status).toBe('draft');
    expect(await stockRows([draft.variants[0].sku])).toHaveLength(0);
    expect(await outboxRows(id)).toHaveLength(0);
  });

  it('reports availability as stock minus reservations', async () => {
    const draft = input();
    const { id } = await saveDraft.execute({ input: draft });
    await publish.execute({ productId: id });
    const target = draft.variants[0].sku;

    await query(
      'UPDATE inventory.stock_item SET stock_count = 5, reserved_count = 2 WHERE sku = $1',
      [target],
    );
    const availability = await inventory.getAvailability([target]);

    expect(availability).toEqual([
      { sku: target, available: 3, isMadeToOrder: false },
    ]);
  });

  it('reports an unknown sku as unavailable rather than throwing', async () => {
    expect(await inventory.getAvailability(['AM-NOPE-0001'])).toEqual([]);
  });
});
