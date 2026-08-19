import { DataSource, QueryFailedError } from 'typeorm';
import appDataSource from '../src/database/data-source';

describe('content schema', () => {
  let db: DataSource;

  type IdRow = { id: string };

  const query = async <T = unknown>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> => await db.query(sql, params);

  const insertProduct = (over: Record<string, unknown> = {}) => {
    const row = {
      slug: `ring-${Math.random().toString(36).slice(2, 10)}`,
      status: 'draft',
      name: JSON.stringify({ uk: 'Каблучка', en: 'Ring' }),
      type: 'ring',
      metal: 'gold',
      fineness: '585',
      metal_colors: '{white}',
      has_assay_mark: true,
      average_weight_grams: 2.4,
      shipping_weight_grams: 60,
      tags: '{new}',
      ...over,
    };

    return query<IdRow>(
      `INSERT INTO content.product
         (slug, status, name, type, metal, fineness, metal_colors, has_assay_mark,
          average_weight_grams, shipping_weight_grams, tags)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING id`,
      [
        row.slug,
        row.status,
        row.name,
        row.type,
        row.metal,
        row.fineness,
        row.metal_colors,
        row.has_assay_mark,
        row.average_weight_grams,
        row.shipping_weight_grams,
        row.tags,
      ],
    );
  };

  const insertVariant = (
    productId: string,
    over: Record<string, unknown> = {},
  ) => {
    const row = {
      sku: `AM-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      metal_color: 'white',
      price_uah: 4599000,
      ...over,
    };

    return query<IdRow>(
      `INSERT INTO content.product_variant (product_id, sku, metal_color, price_uah)
       VALUES ($1,$2,$3,$4) RETURNING id`,
      [productId, row.sku, row.metal_color, row.price_uah],
    );
  };

  beforeAll(async () => {
    db = await appDataSource.initialize();
  });

  afterAll(async () => {
    await query('TRUNCATE content.product CASCADE');
    await db.destroy();
  });

  it('creates the content schema', async () => {
    const [row] = await query<{ exists: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'content') AS exists`,
    );

    const { exists } = row;

    expect(exists).toBe(true);
  });

  it('rejects two products with the same slug', async () => {
    const slug = `ring-dup-${Date.now()}`;
    await insertProduct({ slug });

    await expect(insertProduct({ slug })).rejects.toBeInstanceOf(
      QueryFailedError,
    );
  });

  it('rejects two variants with the same sku, even across products', async () => {
    const [first] = await insertProduct();
    const [second] = await insertProduct();
    const sku = `AM-DUP-${Date.now()}`.slice(0, 30).toUpperCase();

    await insertVariant(first.id, { sku });

    await expect(insertVariant(second.id, { sku })).rejects.toBeInstanceOf(
      QueryFailedError,
    );
  });

  it('rejects a non-positive price, because money is integer kopiyky', async () => {
    const [product] = await insertProduct();

    await expect(
      insertVariant(product.id, { price_uah: 0 }),
    ).rejects.toBeInstanceOf(QueryFailedError);
  });

  it('rejects a status outside the enum', async () => {
    await expect(insertProduct({ status: 'live' })).rejects.toBeInstanceOf(
      QueryFailedError,
    );
  });

  it('deletes variants with their product', async () => {
    const [product] = await insertProduct();
    await insertVariant(product.id);

    await query('DELETE FROM content.product WHERE id = $1', [product.id]);
    const rows = await query(
      'SELECT 1 FROM content.product_variant WHERE product_id = $1',
      [product.id],
    );

    expect(rows).toHaveLength(0);
  });

  it('keeps a revision row per save, newest first', async () => {
    const [product] = await insertProduct();

    for (const note of ['first', 'second']) {
      await query(
        `INSERT INTO content.product_revision (product_id, snapshot) VALUES ($1, $2)`,
        [product.id, JSON.stringify({ note })],
      );
    }

    const rows = await query<{ snapshot: { note: string } }>(
      `SELECT snapshot FROM content.product_revision WHERE product_id = $1 ORDER BY created_at DESC, id DESC`,
      [product.id],
    );

    expect(rows).toHaveLength(2);
    expect(rows[0].snapshot).toEqual({ note: 'second' });
  });

  it('refuses to point a product image at a missing asset', async () => {
    const [product] = await insertProduct();

    await expect(
      query(
        `INSERT INTO content.product_image (product_id, asset_id, alt, "order") VALUES ($1,$2,$3,$4)`,
        [
          product.id,
          '00000000-0000-0000-0000-000000000000',
          JSON.stringify({ uk: 'a', en: 'a' }),
          0,
        ],
      ),
    ).rejects.toBeInstanceOf(QueryFailedError);
  });
});
