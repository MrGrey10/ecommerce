import type { EntityManager } from 'typeorm';
import type { ProductDraftInput } from '@art-mento/shared-types';
import appDataSource from '../src/database/data-source';
import { Product } from '../src/contexts/content/domain/entities/product.aggregate';
import { TypeOrmProductRepository } from '../src/contexts/content/infrastructure/db/product.repository';
import { OutboxService } from '../src/system/outbox/outbox.service';
import { MediaAssetEntity } from '../src/contexts/content/infrastructure/db/media-asset.entity';
import { SlugTakenError } from '../src/contexts/content/domain/errors/slug-taken.error';
import { DuplicateSkuError } from '../src/contexts/content/domain/errors/duplicate-sku.error';

describe('TypeOrmProductRepository', () => {
  let assetId: string;

  const uniqueSuffix = () => Math.random().toString(36).slice(2, 8);

  const input = (over: Partial<ProductDraftInput> = {}): ProductDraftInput =>
    ({
      slug: `ring-${uniqueSuffix()}`,
      name: { uk: 'Каблучка', en: 'Ring' },
      type: 'ring',
      metal: 'gold',
      metalColors: ['white', 'yellow'],
      fineness: '585',
      hasAssayMark: true,
      averageWeightGrams: 2.4,
      shippingWeightGrams: 60,
      stones: [
        {
          kind: 'diamond',
          caratTotal: 0.25,
          count: 3,
          origin: 'natural',
          certificate: { lab: 'GIA', number: '2141438171' },
        },
      ],
      images: [
        {
          assetId,
          alt: { uk: 'Каблучка', en: 'Ring' },
          focal: { x: 0.5, y: 0.4 },
          order: 0,
        },
      ],
      variants: [
        {
          sku: `AM-${uniqueSuffix().toUpperCase()}`,
          metalColor: 'white',
          size: '17',
          priceUah: 4599000,
          order: 0,
        },
        {
          sku: `AM-${uniqueSuffix().toUpperCase()}`,
          metalColor: 'yellow',
          size: '18',
          priceUah: 4799000,
          compareAtPriceUah: 5299000,
          order: 1,
        },
      ],
      tags: ['new'],
      relatedProductIds: [],
      ...over,
    }) as ProductDraftInput;

  const withRepo = <T>(
    work: (
      repo: TypeOrmProductRepository,
      manager: EntityManager,
    ) => Promise<T>,
  ): Promise<T> =>
    appDataSource.transaction((manager) =>
      work(new TypeOrmProductRepository(manager), manager),
    );

  const query = async <T = unknown>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> => await appDataSource.query(sql, params);

  const countOutbox = async (): Promise<number> => {
    const [row] = await query<{ count: number }>(
      'SELECT count(*)::int AS count FROM system.outbox',
    );

    return row.count;
  };

  beforeAll(async () => {
    await appDataSource.initialize();
    const asset = await appDataSource.getRepository(MediaAssetEntity).save({
      key: `dev/${uniqueSuffix()}.jpg`,
      mime: 'image/jpeg',
      bytes: 120_000,
      width: 1200,
      height: 1200,
      checksum: 'a'.repeat(64),
      ready: true,
    });
    assetId = asset.id;
  });

  afterAll(async () => {
    await query('TRUNCATE content.product CASCADE');
    await query('TRUNCATE system.outbox');
    await query('DELETE FROM content.media_asset');
    await appDataSource.destroy();
  });

  it('round-trips a draft with variants, stones and images', async () => {
    const draft = Product.draft(input());

    await withRepo((repo) => repo.save(draft));
    const loaded = await withRepo((repo) => repo.findBySlug(draft.slug));

    expect(loaded).not.toBeNull();
    expect(loaded?.status).toBe('draft');
    expect(loaded?.toProps().name).toEqual({ uk: 'Каблучка', en: 'Ring' });
    expect(loaded?.toProps().variants).toHaveLength(2);
    expect(loaded?.toProps().stones[0]).toMatchObject({
      kind: 'diamond',
      count: 3,
    });
    expect(loaded?.toProps().images[0]).toMatchObject({ assetId, order: 0 });
  });

  it('keeps variant order stable', async () => {
    const draft = Product.draft(input());
    await withRepo((repo) => repo.save(draft));

    const loaded = await withRepo((repo) => repo.findBySlug(draft.slug));

    expect(loaded?.toProps().variants.map((v) => v.size)).toEqual(['17', '18']);
  });

  it('stores numbers as numbers, not as strings from the driver', async () => {
    const draft = Product.draft(input());
    await withRepo((repo) => repo.save(draft));

    const loaded = await withRepo((repo) => repo.findBySlug(draft.slug));
    const props = loaded!.toProps();

    expect(typeof props.averageWeightGrams).toBe('number');
    expect(typeof props.variants[0].priceUah).toBe('number');
    expect(props.variants[1].compareAtPriceUah).toBe(5299000);
  });

  it('appends no revision when a save changes nothing', async () => {
    const draft = Product.draft(input());
    await withRepo((repo) => repo.save(draft));
    await withRepo((repo) => repo.save(draft));
    await withRepo((repo) => repo.save(draft));

    const revisions = await query<{ snapshot: unknown }>(
      'SELECT snapshot FROM content.product_revision WHERE product_id = $1',
      [draft.id],
    );

    expect(revisions).toHaveLength(1);
  });

  it('appends a revision again once the content really changes', async () => {
    const draft = Product.draft(input());
    await withRepo((repo) => repo.save(draft));
    await withRepo((repo) => repo.save(draft));

    draft.update({ ...draft.toProps(), tags: ['outlet'] });
    await withRepo((repo) => repo.save(draft));

    const revisions = await query<{ snapshot: { tags: string[] } }>(
      'SELECT snapshot FROM content.product_revision WHERE product_id = $1 ORDER BY created_at ASC, id ASC',
      [draft.id],
    );

    expect(revisions.map((row) => row.snapshot.tags)).toEqual([
      ['new'],
      ['outlet'],
    ]);
  });

  it('appends one revision per changing save', async () => {
    const draft = Product.draft(input());
    await withRepo((repo) => repo.save(draft));

    draft.update({ ...draft.toProps(), tags: ['bestseller'] });
    await withRepo((repo) => repo.save(draft));

    const revisions = await query<{ snapshot: { tags: string[] } }>(
      'SELECT snapshot FROM content.product_revision WHERE product_id = $1 ORDER BY created_at ASC, id ASC',
      [draft.id],
    );

    expect(revisions).toHaveLength(2);
    expect(revisions[0].snapshot.tags).toEqual(['new']);
    expect(revisions[1].snapshot.tags).toEqual(['bestseller']);
  });

  it('replaces variants on update instead of duplicating them', async () => {
    const draft = Product.draft(input());
    await withRepo((repo) => repo.save(draft));

    const props = draft.toProps();
    draft.update({ ...props, variants: [props.variants[0]] });
    await withRepo((repo) => repo.save(draft));

    const loaded = await withRepo((repo) => repo.findBySlug(draft.slug));

    expect(loaded?.toProps().variants).toHaveLength(1);
  });

  it('maps a taken slug to a domain error', async () => {
    const first = Product.draft(input());
    await withRepo((repo) => repo.save(first));

    const second = Product.draft(input({ slug: first.slug }));

    await expect(withRepo((repo) => repo.save(second))).rejects.toBeInstanceOf(
      SlugTakenError,
    );
  });

  it('maps a sku that another product already owns to a domain error', async () => {
    const first = Product.draft(input());
    await withRepo((repo) => repo.save(first));

    const second = Product.draft(input({ variants: first.toProps().variants }));

    await expect(withRepo((repo) => repo.save(second))).rejects.toBeInstanceOf(
      DuplicateSkuError,
    );
  });

  it('writes the aggregate events to the outbox in the same transaction', async () => {
    const before = await countOutbox();
    const draft = Product.draft(input());
    draft.publish();

    await withRepo(async (repo, manager) => {
      await repo.save(draft);
      await new OutboxService(manager).add(draft.pullEvents());
    });

    const rows = await query<{
      event_id: string;
      name: string;
      payload: { slug: string };
      sent_at: string | null;
      attempts: number;
    }>(
      'SELECT event_id, name, payload, sent_at, attempts FROM system.outbox ORDER BY created_at DESC LIMIT 1',
    );

    expect(await countOutbox()).toBe(before + 1);
    expect(rows[0].name).toBe('content.published');
    expect(rows[0].payload.slug).toBe(draft.slug);
    expect(rows[0].sent_at).toBeNull();
    expect(rows[0].attempts).toBe(0);
  });

  it('rolls the outbox row back with the aggregate when the transaction fails', async () => {
    const before = await countOutbox();
    const draft = Product.draft(input());
    draft.publish();

    await expect(
      withRepo(async (repo, manager) => {
        await repo.save(draft);
        await new OutboxService(manager).add(draft.pullEvents());
        throw new Error('payment of attention failed');
      }),
    ).rejects.toThrow('payment of attention failed');

    const loaded = await withRepo((repo) => repo.findBySlug(draft.slug));

    expect(loaded).toBeNull();
    expect(await countOutbox()).toBe(before);
  });

  it('ignores an event id it has already stored, so a retried publish adds nothing', async () => {
    const draft = Product.draft(input());
    draft.publish();
    const events = draft.pullEvents();

    await withRepo(async (repo, manager) => {
      await repo.save(draft);
      await new OutboxService(manager).add(events);
    });
    const after = await countOutbox();

    await appDataSource.transaction((manager) =>
      new OutboxService(manager).add(events),
    );

    expect(await countOutbox()).toBe(after);
  });

  it('lists published products only', async () => {
    const published = Product.draft(input());
    published.publish();
    const drafted = Product.draft(input());

    await withRepo((repo) => repo.save(published));
    await withRepo((repo) => repo.save(drafted));

    const slugs = await withRepo((repo) => repo.listPublishedSlugs());

    expect(slugs).toContain(published.slug);
    expect(slugs).not.toContain(drafted.slug);
  });
});
