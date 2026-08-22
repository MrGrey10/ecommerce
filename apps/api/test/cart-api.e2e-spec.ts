import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import Redis from 'ioredis';
import request from 'supertest';
import {
  CART_MAX_LINES,
  type CartView,
  type VariantInput,
} from '@art-mento/shared-types';
import { AppModule } from '../src/app.module';
import { CART_STORE } from '../src/contexts/cart/domain/ports/cart-store.port';
import { RedisCartStore } from '../src/contexts/cart/infrastructure/redis-cart.store';
import { DomainErrorFilter } from '../src/system/http/domain-error.filter';
import { createRedisClient } from '../src/system/redis/redis.module';
import appDataSource from '../src/database/data-source';
import {
  createContentFixtures,
  type ContentFixtures,
} from './published-product.fixture';

describe('cart HTTP surface', () => {
  let app: INestApplication;
  let fixtures: ContentFixtures;
  let redis: Redis;
  let sku: string;

  const http = () => request(app.getHttpServer() as Server);
  const asBody = <T>(response: { body: unknown }): T => response.body as T;
  const sessions: string[] = [];
  const session = () => {
    const id = randomUUID();
    sessions.push(id);

    return id;
  };
  const uniqueSuffix = () =>
    Math.random().toString(36).slice(2, 8).toUpperCase();

  const setStock = (target: string, count: number) =>
    appDataSource.query(
      `INSERT INTO inventory.stock_item (sku, stock_count, reserved_count, is_made_to_order)
       VALUES ($1, $2, 0, false)
       ON CONFLICT (sku) DO UPDATE SET stock_count = $2, reserved_count = 0, is_made_to_order = false`,
      [target, count],
    );

  const setPrice = (target: string, priceUah: number) =>
    appDataSource.query(
      'UPDATE content.product_variant SET price_uah = $2 WHERE sku = $1',
      [target, priceUah],
    );

  beforeAll(async () => {
    await appDataSource.initialize();
    fixtures = createContentFixtures(appDataSource);

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new DomainErrorFilter());
    await app.init();

    redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6380');

    const published = await fixtures.publishedProduct();
    sku = published.sku;
    await setStock(sku, 9);
  });

  afterAll(async () => {
    if (sessions.length > 0) {
      await redis.del(sessions.map((id) => `cart:${id}`));
    }

    await redis.quit();
    await fixtures.teardown();
    await app.close();
    await appDataSource.destroy();
  });

  it('answers an empty cart for a session it has never seen', async () => {
    const response = await http()
      .get('/api/cart')
      .set('x-cart-session', session())
      .expect(200);

    const view = asBody<CartView>(response);
    expect(view.lines).toEqual([]);
    expect(view.itemCount).toBe(0);
    expect(view.checkoutReady).toBe(false);
  });

  it('mints no redis key for a get with a session it has never seen', async () => {
    const id = session();

    await http().get('/api/cart').set('x-cart-session', id).expect(200);

    expect(await redis.exists(`cart:${id}`)).toBe(0);
  });

  it('refuses a cart call with no session header', async () => {
    await http().get('/api/cart').expect(400);
  });

  it('refuses a session id the proxy could never have minted', async () => {
    await http()
      .get('/api/cart')
      .set('x-cart-session', 'not-a-uuid')
      .expect(400);
  });

  it('refuses a whitespace only session id', async () => {
    await http().get('/api/cart').set('x-cart-session', '   ').expect(400);
  });

  it('adds a line and prices it', async () => {
    const id = session();

    const response = await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 2 })
      .expect(200);

    const view = asBody<CartView>(response);
    expect(view.lines).toHaveLength(1);
    expect(view.lines[0].quantity).toBe(2);
    expect(view.subtotalUah).toBe(view.lines[0].unitPriceUah * 2);
    expect(view.checkoutReady).toBe(true);
  });

  it('raises the quantity when the same sku is added again', async () => {
    const id = session();
    await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 2 });

    const response = await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 3 })
      .expect(200);

    const view = asBody<CartView>(response);
    expect(view.lines).toHaveLength(1);
    expect(view.lines[0].quantity).toBe(5);
  });

  it('keeps the price the buyer first saw when the same sku is added again', async () => {
    const id = session();
    const first = await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 1 })
      .expect(200);
    const original = asBody<CartView>(first).lines[0].addedPriceUah;

    await setPrice(sku, original + 50000);

    const response = await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 1 })
      .expect(200);

    const view = asBody<CartView>(response);
    expect(view.lines).toHaveLength(1);
    expect(view.lines[0].addedPriceUah).toBe(original);
    expect(view.lines[0].unitPriceUah).toBe(original + 50000);

    await setPrice(sku, original);
  });

  it('refuses to raise a quantity past the cap', async () => {
    const id = session();
    await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 9 });

    await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 5 })
      .expect(400);
  });

  it('refuses a line past the twenty line cap', async () => {
    const batch = uniqueSuffix();
    const variants: VariantInput[] = Array.from(
      { length: CART_MAX_LINES + 1 },
      (_, index) => ({
        sku: `AM-${batch}-${index}`,
        metalColor: 'white' as const,
        size: String(index + 1),
        priceUah: 1000000 + index,
        order: index,
      }),
    );
    await fixtures.publishedProduct({ variants });
    const id = session();

    for (const variant of variants.slice(0, CART_MAX_LINES)) {
      await http()
        .post('/api/cart/items')
        .set('x-cart-session', id)
        .send({ sku: variant.sku, quantity: 1 })
        .expect(200);
    }

    await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku: variants[CART_MAX_LINES].sku, quantity: 1 })
      .expect(400);
  });

  it('refuses a sku the catalog does not publish', async () => {
    const response = await http()
      .post('/api/cart/items')
      .set('x-cart-session', session())
      .send({ sku: 'AM-NOT-A-SKU', quantity: 1 })
      .expect(404);

    expect(asBody<{ error: { code: string } }>(response).error.code).toBe(
      'NOT_FOUND',
    );
  });

  it('refuses a sku that belongs to a draft, so work in progress cannot be bought', async () => {
    const draft = await fixtures.draftProduct();

    const response = await http()
      .post('/api/cart/items')
      .set('x-cart-session', session())
      .send({ sku: draft.sku, quantity: 1 })
      .expect(404);

    expect(asBody<{ error: { code: string } }>(response).error.code).toBe(
      'NOT_FOUND',
    );
  });

  it('refuses a quantity of zero, since delete is how a line goes', async () => {
    await http()
      .post('/api/cart/items')
      .set('x-cart-session', session())
      .send({ sku, quantity: 0 })
      .expect(400);
  });

  it('refuses a patch quantity of zero, since delete is how a line goes', async () => {
    const id = session();
    await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 1 })
      .expect(200);

    await http()
      .patch(`/api/cart/items/${sku}`)
      .set('x-cart-session', id)
      .send({ quantity: 0 })
      .expect(400);
  });

  it('sets a quantity', async () => {
    const id = session();
    await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 2 });

    const response = await http()
      .patch(`/api/cart/items/${sku}`)
      .set('x-cart-session', id)
      .send({ quantity: 4 })
      .expect(200);

    expect(asBody<CartView>(response).lines[0].quantity).toBe(4);
  });

  it('answers 404 when setting the quantity of a line that is not there', async () => {
    await http()
      .patch(`/api/cart/items/${sku}`)
      .set('x-cart-session', session())
      .send({ quantity: 2 })
      .expect(404);
  });

  it('removes a line', async () => {
    const id = session();
    await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 1 });

    const response = await http()
      .delete(`/api/cart/items/${sku}`)
      .set('x-cart-session', id)
      .expect(200);

    expect(asBody<CartView>(response).lines).toEqual([]);
  });

  it('clears a cart', async () => {
    const id = session();
    await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 1 });

    const response = await http()
      .delete('/api/cart')
      .set('x-cart-session', id)
      .expect(200);

    expect(asBody<CartView>(response).itemCount).toBe(0);
  });

  it('reads a cart whose redis key vanished as an empty cart', async () => {
    const id = session();
    await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 1 })
      .expect(200);
    await redis.del(`cart:${id}`);

    const response = await http()
      .get('/api/cart')
      .set('x-cart-session', id)
      .expect(200);

    const view = asBody<CartView>(response);
    expect(view.lines).toEqual([]);
    expect(view.itemCount).toBe(0);
  });

  it('flags a line whose stock fell below the quantity, without editing it', async () => {
    const id = session();
    await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 5 });
    await setStock(sku, 1);

    const response = await http()
      .get('/api/cart')
      .set('x-cart-session', id)
      .expect(200);

    const view = asBody<CartView>(response);
    expect(view.lines[0].quantity).toBe(5);
    expect(view.lines[0].availability).toBe('insufficient');
    expect(view.checkoutReady).toBe(false);

    await setStock(sku, 9);
  });

  it('flags a line whose stock ran out entirely, without editing it', async () => {
    const id = session();
    await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 2 })
      .expect(200);
    await setStock(sku, 0);

    const response = await http()
      .get('/api/cart')
      .set('x-cart-session', id)
      .expect(200);

    const view = asBody<CartView>(response);
    expect(view.lines[0].quantity).toBe(2);
    expect(view.lines[0].availability).toBe('insufficient');
    expect(view.lines[0].available).toBe(0);
    expect(view.issues).toEqual([{ sku, kind: 'insufficient-stock' }]);
    expect(view.checkoutReady).toBe(false);

    await setStock(sku, 9);
  });

  it('charges the new price and flags the change when a price moves under a live cart', async () => {
    const id = session();
    const added = await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 1 })
      .expect(200);
    const original = asBody<CartView>(added).lines[0].unitPriceUah;

    await setPrice(sku, original + 100000);

    const response = await http()
      .get('/api/cart')
      .set('x-cart-session', id)
      .expect(200);
    const view = asBody<CartView>(response);

    expect(view.lines[0].unitPriceUah).toBe(original + 100000);
    expect(view.lines[0].addedPriceUah).toBe(original);
    expect(view.lines[0].priceChanged).toBe(true);
    expect(view.checkoutReady).toBe(true);

    await setPrice(sku, original);
  });
});

describe('cart HTTP surface with an unreachable redis', () => {
  let app: INestApplication;
  let offline: Redis;

  beforeAll(async () => {
    offline = createRedisClient('redis://localhost:6399', {
      connectTimeout: 200,
      maxRetriesPerRequest: 1,
      disconnectTimeout: 100,
    });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CART_STORE)
      .useValue(new RedisCartStore(offline))
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new DomainErrorFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    offline.disconnect();
  });

  it('answers 503, so the storefront keeps browsing while the cart is down', async () => {
    const response = await request(app.getHttpServer() as Server)
      .get('/api/cart')
      .set('x-cart-session', randomUUID())
      .expect(503);

    expect((response.body as { error: { code: string } }).error.code).toBe(
      'SERVICE_UNAVAILABLE',
    );
  });
});
