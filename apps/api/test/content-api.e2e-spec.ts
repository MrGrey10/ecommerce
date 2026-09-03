import type { Server } from 'node:http';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import type { ProductDraftInput } from '@art-mento/shared-types';
import { AppModule } from '../src/app.module';
import { DomainErrorFilter } from '../src/system/http/domain-error.filter';
import appDataSource from '../src/database/data-source';
import { MediaAssetEntity } from '../src/contexts/content/infrastructure/db/media-asset.entity';

describe('content HTTP surface', () => {
  let app: INestApplication;
  let assetId: string;

  interface ErrorBody {
    error: { code: string; message: string };
  }

  interface UploadBody {
    assetId: string;
    key: string;
    uploadUrl: string;
  }

  const asBody = <T>(response: { body: unknown }): T => response.body as T;

  const http = () => request(app.getHttpServer() as Server);

  const uniqueSuffix = () => Math.random().toString(36).slice(2, 8);
  const sku = () => `AM-${uniqueSuffix().toUpperCase()}`;

  const token = (
    payload: Record<string, unknown>,
    secret: string,
    expiresIn = '10m',
  ) =>
    Promise.resolve(
      jwt.sign(payload, secret, {
        algorithm: 'HS256',
        expiresIn,
      } as jwt.SignOptions),
    );

  const adminToken = () =>
    token(
      { sub: 'admin-1', role: 'admin', aud: 'api' },
      process.env.NEXTAUTH_SECRET!,
      '60s',
    );
  const sessionCookieToken = () =>
    token(
      { sub: 'admin-1', role: 'admin' },
      process.env.NEXTAUTH_SECRET!,
      '8h',
    );
  const customerToken = () =>
    token(
      { sub: 'buyer-1', role: 'customer', aud: 'api' },
      process.env.NEXTAUTH_SECRET!,
      '60s',
    );
  const previewToken = (productId: string, expiresIn = '10m') =>
    token(
      { sub: productId, aud: 'preview' },
      process.env.PREVIEW_SECRET!,
      expiresIn,
    );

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
      tags: ['new'],
      relatedProductIds: [],
      ...over,
    }) as ProductDraftInput;

  const createDraft = async (over: Partial<ProductDraftInput> = {}) => {
    const body = input(over);
    const response = await http()
      .post('/api/admin/content/products')
      .set('authorization', `Bearer ${await adminToken()}`)
      .send(body)
      .expect(201);

    return { id: (response.body as { id: string }).id, body };
  };

  const publish = async (id: string, expectedStatus = 200) =>
    http()
      .post(`/api/admin/content/products/${id}/publish`)
      .set('authorization', `Bearer ${await adminToken()}`)
      .expect(expectedStatus);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new DomainErrorFilter());
    await app.init();

    await appDataSource.initialize();
    const asset = await appDataSource.getRepository(MediaAssetEntity).save({
      key: `dev/${uniqueSuffix()}.jpg`,
      mime: 'image/jpeg',
      bytes: 100_000,
      width: 900,
      height: 900,
      lqip: 'data:image/jpeg;base64,zzz',
      checksum: 'd'.repeat(64),
      ready: true,
    });
    assetId = asset.id;
  });

  afterAll(async () => {
    await appDataSource.query('TRUNCATE content.product CASCADE');
    await appDataSource.query('TRUNCATE system.outbox');
    await appDataSource.query('TRUNCATE inventory.reservation');
    await appDataSource.query('TRUNCATE inventory.stock_item CASCADE');
    await appDataSource.query('DELETE FROM content.media_asset');
    await appDataSource.destroy();
    await app.close();
  });

  describe('storefront reads', () => {
    it('lists published products with a card image and the cheapest price', async () => {
      const { id, body } = await createDraft({
        metalColors: ['white', 'yellow'],
        variants: [
          {
            sku: sku(),
            metalColor: 'white',
            size: '17',
            priceUah: 5299000,
            order: 0,
          },
          {
            sku: sku(),
            metalColor: 'yellow',
            size: '18',
            priceUah: 4599000,
            order: 1,
          },
        ],
      });
      await publish(id);

      const response = await http().get('/api/content/products').expect(200);
      const listed = (
        response.body as {
          slug: string;
          fromPriceUah: number;
          card: { lqip: string } | null;
        }[]
      ).find((item) => item.slug === body.slug);

      expect(listed).toBeDefined();
      expect(listed?.fromPriceUah).toBe(4599000);
      expect(listed?.card?.lqip).toBe('data:image/jpeg;base64,zzz');
    });

    it('lists the values a filter rail needs: colours, stones, sizes', async () => {
      const { id, body } = await createDraft({
        metalColors: ['white', 'yellow'],
        stones: [
          {
            kind: 'diamond',
            color: 'white',
            caratTotal: 0.25,
            count: 3,
            order: 0,
          },
          {
            kind: 'sapphire',
            color: 'blue',
            caratTotal: 0.4,
            count: 1,
            order: 1,
          },
        ],
        variants: [
          {
            sku: sku(),
            metalColor: 'white',
            size: '16',
            priceUah: 4599000,
            order: 0,
          },
          {
            sku: sku(),
            metalColor: 'yellow',
            size: '17',
            priceUah: 4899000,
            order: 1,
          },
        ],
      } as Partial<ProductDraftInput>);
      await publish(id);

      const response = await http().get('/api/content/products').expect(200);
      const listed = (
        response.body as {
          slug: string;
          metalColors: string[];
          stoneKinds: string[];
          stoneColors: string[];
          sizes: string[];
        }[]
      ).find((item) => item.slug === body.slug);

      expect(listed?.metalColors.sort()).toEqual(['white', 'yellow']);
      expect(listed?.stoneKinds.sort()).toEqual(['diamond', 'sapphire']);
      expect(listed?.stoneColors.sort()).toEqual(['blue', 'white']);
      expect(listed?.sizes.sort()).toEqual(['16', '17']);
    });

    it('leaves the facet fields empty rather than absent when a product has no stones', async () => {
      const { id, body } = await createDraft({ stones: [] });
      await publish(id);

      const response = await http().get('/api/content/products').expect(200);
      const listed = (
        response.body as {
          slug: string;
          stoneKinds: string[];
          stoneColors: string[];
        }[]
      ).find((item) => item.slug === body.slug);

      expect(listed?.stoneKinds).toEqual([]);
      expect(listed?.stoneColors).toEqual([]);
    });

    it('hides drafts from the list', async () => {
      const { body } = await createDraft();

      const response = await http().get('/api/content/products').expect(200);

      expect(
        (response.body as { slug: string }[]).map((item) => item.slug),
      ).not.toContain(body.slug);
    });

    it('returns a published product by slug with variants and images', async () => {
      const { id, body } = await createDraft();
      await publish(id);

      const response = await http()
        .get(`/api/content/products/${body.slug}`)
        .expect(200);

      expect(response.body).toMatchObject({
        slug: body.slug,
        status: 'published',
      });
      const detail = asBody<{
        variants: unknown[];
        images: { assetId: string }[];
      }>(response);

      expect(detail.variants).toHaveLength(1);
      expect(detail.images[0].assetId).toBe(assetId);
    });

    it('answers 404 for a draft slug', async () => {
      const { body } = await createDraft();

      await http().get(`/api/content/products/${body.slug}`).expect(404);
    });

    it('answers 404 for an unknown slug, in our error format', async () => {
      const response = await http()
        .get('/api/content/products/nope-nope')
        .expect(404);

      expect(asBody<ErrorBody>(response).error.code).toBe('NOT_FOUND');
      expect(typeof asBody<ErrorBody>(response).error.message).toBe('string');
    });
  });

  describe('draft preview', () => {
    it('refuses a request with no token', async () => {
      const { id } = await createDraft();

      await http().get(`/api/content/preview/products/${id}`).expect(401);
    });

    it('refuses a token signed with the wrong secret', async () => {
      const { id } = await createDraft();
      const wrong = await token({ sub: id, aud: 'preview' }, 'x'.repeat(32));

      await http()
        .get(`/api/content/preview/products/${id}?token=${wrong}`)
        .expect(401);
    });

    it('refuses an expired token', async () => {
      const { id } = await createDraft();
      const expired = await token(
        { sub: id, aud: 'preview' },
        process.env.PREVIEW_SECRET!,
        '-1m',
      );

      await http()
        .get(`/api/content/preview/products/${id}?token=${expired}`)
        .expect(401);
    });

    it('refuses a token minted for a different product', async () => {
      const { id } = await createDraft();
      const other = await createDraft();

      await http()
        .get(
          `/api/content/preview/products/${id}?token=${await previewToken(other.id)}`,
        )
        .expect(401);
    });

    it('returns the draft with a valid token', async () => {
      const { id, body } = await createDraft();

      const response = await http()
        .get(
          `/api/content/preview/products/${id}?token=${await previewToken(id)}`,
        )
        .expect(200);

      expect(response.body).toMatchObject({ slug: body.slug, status: 'draft' });
    });
  });

  describe('admin writes', () => {
    it('refuses an unauthenticated write', async () => {
      await http()
        .post('/api/admin/content/products')
        .send(input())
        .expect(401);
    });

    it('refuses a customer role', async () => {
      await http()
        .post('/api/admin/content/products')
        .set('authorization', `Bearer ${await customerToken()}`)
        .send(input())
        .expect(403);
    });

    it('rejects an invalid payload with our error format', async () => {
      const response = await http()
        .post('/api/admin/content/products')
        .set('authorization', `Bearer ${await adminToken()}`)
        .send({ ...input(), slug: 'Not A Slug' })
        .expect(400);

      expect(asBody<ErrorBody>(response).error.code).toBe('VALIDATION_FAILED');
    });

    it('updates a draft through PATCH', async () => {
      const { id, body } = await createDraft();

      await http()
        .patch(`/api/admin/content/products/${id}`)
        .set('authorization', `Bearer ${await adminToken()}`)
        .send({ ...body, tags: ['bestseller'] })
        .expect(200);

      const response = await http()
        .get(
          `/api/content/preview/products/${id}?token=${await previewToken(id)}`,
        )
        .expect(200);

      expect(asBody<{ tags: string[] }>(response).tags).toEqual(['bestseller']);
    });

    it('publishes and reports the skus it made live', async () => {
      const { id, body } = await createDraft();

      const response = await publish(id);

      expect(response.body).toMatchObject({ id, slug: body.slug });
      expect(asBody<{ skus: string[] }>(response).skus).toEqual(
        body.variants.map((variant) => variant.sku),
      );
    });

    it('refuses to publish a product with no variants', async () => {
      const { id } = await createDraft({ variants: [] });

      const response = await publish(id, 400);

      expect(asBody<ErrorBody>(response).error.code).toBe('VALIDATION_FAILED');
    });

    it('refuses the long-lived session cookie as an api bearer', async () => {
      await http()
        .get('/api/admin/content/products')
        .set('authorization', `Bearer ${await sessionCookieToken()}`)
        .expect(401);
    });

    it('refuses an api token that is older than its short life', async () => {
      const stale = await token(
        {
          sub: 'admin-1',
          role: 'admin',
          aud: 'api',
          iat: Math.floor(Date.now() / 1000) - 600,
        },
        process.env.NEXTAUTH_SECRET!,
        '30m',
      );

      await http()
        .get('/api/admin/content/products')
        .set('authorization', `Bearer ${stale}`)
        .expect(401);
    });

    it('restores an earlier revision onto the document', async () => {
      const created = await createDraft({ tags: ['new'] });
      await http()
        .patch(`/api/admin/content/products/${created.id}`)
        .set('authorization', `Bearer ${await adminToken()}`)
        .send({ ...created.body, tags: ['outlet'] })
        .expect(200);

      const revisions = await http()
        .get(`/api/admin/content/products/${created.id}/revisions`)
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(200);

      const first = asBody<{ id: string; tags: string[] }[]>(revisions).at(-1)!;
      expect(first.tags).toEqual(['new']);

      await http()
        .post(
          `/api/admin/content/products/${created.id}/revisions/${first.id}/restore`,
        )
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(200);

      const after = await http()
        .get(`/api/admin/content/products/${created.id}`)
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(200);

      expect(asBody<{ tags: string[] }>(after).tags).toEqual(['new']);
    });

    it('refuses to restore a revision that belongs to another product', async () => {
      const mine = await createDraft({});
      const other = await createDraft({});

      const revisions = await http()
        .get(`/api/admin/content/products/${other.id}/revisions`)
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(200);

      const foreign = asBody<{ id: string }[]>(revisions)[0];

      await http()
        .post(
          `/api/admin/content/products/${mine.id}/revisions/${foreign.id}/restore`,
        )
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(404);
    });

    it('refuses a restore from a caller who is not an admin', async () => {
      const created = await createDraft({});

      await http()
        .post(
          `/api/admin/content/products/${created.id}/revisions/00000000-0000-0000-0000-000000000000/restore`,
        )
        .set('authorization', `Bearer ${await customerToken()}`)
        .expect(403);
    });

    it('rejects a malformed id as a bad request, not an internal error', async () => {
      const response = await http()
        .get('/api/admin/content/products/not-a-uuid')
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(400);

      expect(asBody<{ error: { code: string } }>(response).error.code).toBe(
        'VALIDATION_FAILED',
      );
    });

    it('rejects a malformed id on publish too', async () => {
      await http()
        .post('/api/admin/content/products/not-a-uuid/publish')
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(400);
    });

    it('names its code when a request carries no token', async () => {
      const response = await http()
        .get('/api/admin/content/products')
        .expect(401);

      expect(asBody<{ error: { code: string } }>(response).error.code).toBe(
        'UNAUTHORIZED',
      );
    });

    it('answers 404 when publishing something that does not exist', async () => {
      await http()
        .post(
          '/api/admin/content/products/00000000-0000-0000-0000-000000000000/publish',
        )
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(404);
    });
  });

  describe('admin media', () => {
    it('returns a presigned upload url', async () => {
      const response = await http()
        .post('/api/admin/media/upload-url')
        .set('authorization', `Bearer ${await adminToken()}`)
        .send({ mime: 'image/jpeg', bytes: 120_000, checksum: 'e'.repeat(64) })
        .expect(201);

      expect(asBody<UploadBody>(response).uploadUrl).toContain(
        asBody<UploadBody>(response).key,
      );
      expect(asBody<UploadBody>(response).assetId).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('refuses a mime type we do not serve', async () => {
      const response = await http()
        .post('/api/admin/media/upload-url')
        .set('authorization', `Bearer ${await adminToken()}`)
        .send({ mime: 'image/svg+xml', bytes: 1000, checksum: 'e'.repeat(64) })
        .expect(400);

      expect(asBody<ErrorBody>(response).error.code).toBe('VALIDATION_FAILED');
    });

    it('refuses to register an asset whose object never arrived', async () => {
      const requested = await http()
        .post('/api/admin/media/upload-url')
        .set('authorization', `Bearer ${await adminToken()}`)
        .send({ mime: 'image/jpeg', bytes: 120_000, checksum: 'e'.repeat(64) })
        .expect(201);

      await http()
        .post('/api/admin/media/register')
        .set('authorization', `Bearer ${await adminToken()}`)
        .send({
          assetId: asBody<UploadBody>(requested).assetId,
          width: 10,
          height: 10,
        })
        .expect(400);
    });

    it('lists the assets an editor can pick from, newest first', async () => {
      const response = await http()
        .get('/api/admin/media')
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(200);

      const assets = asBody<
        {
          id: string;
          key: string;
          createdAt: string;
          referenceCount: number;
        }[]
      >(response);

      expect(assets.length).toBeGreaterThan(0);
      expect(assets[0].key).toBeDefined();
      const stamps = assets.map((asset) => asset.createdAt);
      expect([...stamps].sort().reverse()).toEqual(stamps);
    });

    it('renames the alt text of an asset, per locale', async () => {
      const response = await http()
        .get('/api/admin/media')
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(200);
      const target = asBody<{ id: string }[]>(response)[0];

      const updated = await http()
        .patch(`/api/admin/media/${target.id}`)
        .set('authorization', `Bearer ${await adminToken()}`)
        .send({ alt: { uk: 'Каблучка на білому тлі', en: 'Ring on white' } })
        .expect(200);

      expect(asBody<{ alt: { uk: string } }>(updated).alt.uk).toBe(
        'Каблучка на білому тлі',
      );
    });

    it('refuses to delete an asset a product still uses', async () => {
      const created = await createDraft({});
      const usedAssetId = created.body.images[0].assetId;

      const response = await http()
        .delete(`/api/admin/media/${usedAssetId}`)
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(409);

      expect(asBody<ErrorBody>(response).error.code).toBe('CONFLICT');
    });

    it('deletes an asset nothing references', async () => {
      const requested = await http()
        .post('/api/admin/media/upload-url')
        .set('authorization', `Bearer ${await adminToken()}`)
        .send({ mime: 'image/jpeg', bytes: 120_000, checksum: 'f'.repeat(64) })
        .expect(201);
      const assetId = asBody<UploadBody>(requested).assetId;

      await http()
        .delete(`/api/admin/media/${assetId}`)
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(204);

      const after = await http()
        .get('/api/admin/media')
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(200);

      expect(
        asBody<{ id: string }[]>(after).map((asset) => asset.id),
      ).not.toContain(assetId);
    });

    it('refuses a delete from a caller who is not an admin', async () => {
      await http()
        .delete('/api/admin/media/00000000-0000-0000-0000-000000000000')
        .set('authorization', `Bearer ${await customerToken()}`)
        .expect(403);
    });

    it('refuses media writes without the admin role', async () => {
      await http()
        .post('/api/admin/media/upload-url')
        .set('authorization', `Bearer ${await customerToken()}`)
        .send({ mime: 'image/jpeg', bytes: 1000, checksum: 'e'.repeat(64) })
        .expect(403);
    });
  });

  describe('admin reads', () => {
    it('lists every status with a sku count and price range', async () => {
      const draft = await createDraft();
      const published = await createDraft({
        variants: [
          {
            sku: sku(),
            metalColor: 'white',
            size: '17',
            priceUah: 4599000,
            order: 0,
          },
          {
            sku: sku(),
            metalColor: 'white',
            size: '18',
            priceUah: 5299000,
            order: 1,
          },
        ],
      });
      await publish(published.id);

      const response = await http()
        .get('/api/admin/content/products')
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(200);

      const rows = asBody<
        {
          id: string;
          slug: string;
          status: string;
          variantCount: number;
          fromPriceUah: number | null;
          toPriceUah: number | null;
        }[]
      >(response);
      const listedDraft = rows.find((row) => row.id === draft.id);
      const listedPublished = rows.find((row) => row.id === published.id);

      expect(listedDraft?.status).toBe('draft');
      expect(listedPublished).toMatchObject({
        status: 'published',
        variantCount: 2,
        fromPriceUah: 4599000,
        toPriceUah: 5299000,
      });
    });

    it('filters by status', async () => {
      const { id } = await createDraft();
      await publish(id);

      const response = await http()
        .get('/api/admin/content/products?status=draft')
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(200);

      expect(
        asBody<{ status: string }[]>(response).every(
          (row) => row.status === 'draft',
        ),
      ).toBe(true);
    });

    it('searches by slug', async () => {
      const { id, body } = await createDraft();
      await publish(id);

      const response = await http()
        .get(`/api/admin/content/products?search=${body.slug.slice(0, 8)}`)
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(200);

      expect(
        asBody<{ slug: string }[]>(response).map((row) => row.slug),
      ).toContain(body.slug);
    });

    it('refuses the list without the admin role', async () => {
      await http()
        .get('/api/admin/content/products')
        .set('authorization', `Bearer ${await customerToken()}`)
        .expect(403);
    });

    it('reads one draft in full for the editor', async () => {
      const { id, body } = await createDraft();

      const response = await http()
        .get(`/api/admin/content/products/${id}`)
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(200);

      expect(response.body).toMatchObject({
        id,
        slug: body.slug,
        status: 'draft',
      });
      expect(asBody<{ variants: unknown[] }>(response).variants).toHaveLength(
        1,
      );
    });

    it('answers 404 for an id that does not exist', async () => {
      await http()
        .get('/api/admin/content/products/00000000-0000-0000-0000-000000000000')
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(404);
    });

    it('lists the revisions of one product, newest first', async () => {
      const { id, body } = await createDraft();
      await http()
        .patch(`/api/admin/content/products/${id}`)
        .set('authorization', `Bearer ${await adminToken()}`)
        .send({ ...body, tags: ['bestseller'] })
        .expect(200);

      const response = await http()
        .get(`/api/admin/content/products/${id}/revisions`)
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(200);

      const revisions =
        asBody<{ id: string; createdAt: string; tags: string[] }[]>(response);

      expect(revisions).toHaveLength(2);
      expect(revisions[0].tags).toEqual(['bestseller']);
    });

    it('mints a preview token for a product', async () => {
      const { id } = await createDraft();

      const response = await http()
        .post(`/api/admin/content/products/${id}/preview-token`)
        .set('authorization', `Bearer ${await adminToken()}`)
        .expect(201);

      const token = asBody<{ token: string }>(response).token;

      await http()
        .get(`/api/content/preview/products/${id}?token=${token}`)
        .expect(200);
    });
  });

  describe('availability', () => {
    it('reports price and stock per sku', async () => {
      const { id, body } = await createDraft();
      await publish(id);
      const target = body.variants[0].sku;
      await appDataSource.query(
        'UPDATE inventory.stock_item SET stock_count = 4, reserved_count = 1 WHERE sku = $1',
        [target],
      );

      const response = await http()
        .get(`/api/catalog/availability?skus=${target}`)
        .expect(200);

      expect(response.body).toEqual([
        { sku: target, available: 3, priceUah: 4599000, isMadeToOrder: false },
      ]);
    });

    it('answers 404 when a sku is not in the catalog', async () => {
      const response = await http()
        .get('/api/catalog/availability?skus=AM-GHOST-1')
        .expect(404);

      expect(asBody<ErrorBody>(response).error.code).toBe('NOT_FOUND');
    });

    it('rejects a request with no skus', async () => {
      await http().get('/api/catalog/availability').expect(400);
    });
  });
});
