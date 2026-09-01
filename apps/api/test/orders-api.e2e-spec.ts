import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { OrderByToken, PlacedOrder } from '@art-mento/shared-types';
import { AppModule } from '../src/app.module';
import { DomainErrorFilter } from '../src/system/http/domain-error.filter';
import appDataSource from '../src/database/data-source';
import {
  createContentFixtures,
  type ContentFixtures,
} from './published-product.fixture';

describe('orders HTTP surface', () => {
  let app: INestApplication;
  let fixtures: ContentFixtures;
  let sku: string;
  let priceUah: number;

  const http = () => request(app.getHttpServer() as Server);
  const session = () => randomUUID();

  const body = (over: Record<string, unknown> = {}) => ({
    customerName: 'Оксана Левченко',
    customerPhone: '+380671234567',
    deliveryMethod: 'nova-poshta-branch',
    deliveryAddress: 'Київ, відділення 123',
    expectedTotalUah: priceUah + 8000,
    idempotencyKey: randomUUID(),
    ...over,
  });

  const withCart = async (quantity = 1): Promise<string> => {
    const id = session();
    await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity })
      .expect(200);

    return id;
  };

  const clearHolds = async (): Promise<void> => {
    await appDataSource.query(
      'DELETE FROM inventory.reservation WHERE sku = $1',
      [sku],
    );
    await appDataSource.query(
      'UPDATE inventory.stock_item SET reserved_count = 0 WHERE sku = $1',
      [sku],
    );
  };

  const setStock = async (count: number): Promise<void> => {
    await appDataSource.query(
      'UPDATE inventory.stock_item SET stock_count = $2 WHERE sku = $1',
      [sku, count],
    );
  };

  beforeAll(async () => {
    await appDataSource.initialize();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new DomainErrorFilter());
    await app.init();

    fixtures = createContentFixtures(appDataSource);
    const product = await fixtures.publishedProduct();
    sku = product.sku;
    priceUah = product.priceUah;
    await setStock(9);
  });

  afterAll(async () => {
    await appDataSource.query('TRUNCATE orders."order" CASCADE');
    await appDataSource.query('TRUNCATE orders.order_number_seq');
    await appDataSource.query('TRUNCATE inventory.reservation');
    await fixtures.teardown();
    await app.close();
    await appDataSource.destroy();
  });

  it('places an order, reserves the stock and empties the cart', async () => {
    const id = await withCart(2);

    const response = await http()
      .post('/api/orders')
      .set('x-cart-session', id)
      .send(body({ expectedTotalUah: priceUah * 2 + 8000 }))
      .expect(201);

    const placed = response.body as PlacedOrder;
    expect(placed.order.orderNumber).toMatch(/^AM-\d{4}-\d{4,}$/);
    expect(placed.order.status).toBe('pending');
    expect(placed.order.lines).toHaveLength(1);
    expect(placed.order.subtotalUah).toBe(priceUah * 2);
    expect(placed.order.shippingUah).toBe(8000);
    expect(placed.order.totalUah).toBe(priceUah * 2 + 8000);
    expect(placed.confirmationToken).toMatch(/^[0-9a-f-]{36}$/);

    const reserved = await appDataSource.query<{ reserved_count: number }[]>(
      'SELECT reserved_count FROM inventory.stock_item WHERE sku = $1',
      [sku],
    );
    expect(reserved[0].reserved_count).toBe(2);

    const cart = await http()
      .get('/api/cart')
      .set('x-cart-session', id)
      .expect(200);
    expect((cart.body as { itemCount: number }).itemCount).toBe(0);
  });

  it('snapshots what was sold, so a later edit cannot rewrite it', async () => {
    const id = await withCart();

    const response = await http()
      .post('/api/orders')
      .set('x-cart-session', id)
      .send(body())
      .expect(201);

    const rows = await appDataSource.query<
      { spec_snapshot: { fineness: string } }[]
    >(
      `SELECT spec_snapshot FROM orders.order_line WHERE sku = $1 ORDER BY id DESC LIMIT 1`,
      [sku],
    );
    expect(rows[0].spec_snapshot.fineness).toBe('585');
    expect((response.body as PlacedOrder).order.status).toBe('pending');
  });

  it('refuses a cart with nothing in it', async () => {
    await http()
      .post('/api/orders')
      .set('x-cart-session', session())
      .send(body())
      .expect(400);
  });

  it('refuses a total the buyer was not shown', async () => {
    const id = await withCart();

    const response = await http()
      .post('/api/orders')
      .set('x-cart-session', id)
      .send(body({ expectedTotalUah: 1 }))
      .expect(409);

    const error = response.body as {
      error: { code: string; details: { lines: unknown[] } };
    };
    expect(error.error.code).toBe('PRICE_CHANGED');
    expect(error.error.details.lines).toBeDefined();
  });

  it('refuses to sell more than is left, and reserves nothing', async () => {
    await clearHolds();
    await setStock(1);
    const id = await withCart(3);

    const response = await http()
      .post('/api/orders')
      .set('x-cart-session', id)
      .send(body({ expectedTotalUah: priceUah * 3 + 8000 }));

    expect(response.status).toBe(409);
    expect((response.body as { error: { code: string } }).error.code).toBe(
      'STOCK_INSUFFICIENT',
    );

    const reserved = await appDataSource.query<{ reserved_count: number }[]>(
      'SELECT reserved_count FROM inventory.stock_item WHERE sku = $1',
      [sku],
    );
    expect(reserved[0].reserved_count).toBe(0);
    await setStock(9);
  });

  it('answers the first order when the same key is submitted twice', async () => {
    const id = await withCart();
    const payload = body();

    const first = await http()
      .post('/api/orders')
      .set('x-cart-session', id)
      .send(payload)
      .expect(201);
    const second = await http()
      .post('/api/orders')
      .set('x-cart-session', id)
      .send(payload)
      .expect(200);

    expect((second.body as PlacedOrder).order.orderNumber).toBe(
      (first.body as PlacedOrder).order.orderNumber,
    );
  });

  it('refuses a cart call with no session header', async () => {
    await http().post('/api/orders').send(body()).expect(400);
  });

  it('reads an order back by its confirmation token, and not by its number', async () => {
    const id = await withCart();
    const placed = (
      await http()
        .post('/api/orders')
        .set('x-cart-session', id)
        .send(body())
        .expect(201)
    ).body as PlacedOrder;

    const found = await http()
      .get(`/api/orders/by-token/${placed.confirmationToken}`)
      .expect(200);
    expect((found.body as OrderByToken).order.orderNumber).toBe(
      placed.order.orderNumber,
    );

    await http().get(`/api/orders/by-token/${randomUUID()}`).expect(404);
  });

  it('answers a placed order with a hand-off for the total it charges', async () => {
    const id = await withCart(1);
    const response = await http()
      .post('/api/orders')
      .set('x-cart-session', id)
      .send(body())
      .expect(201);

    const placed = response.body as PlacedOrder;
    const payload = JSON.parse(
      Buffer.from(placed.payment?.data ?? '', 'base64').toString('utf8'),
    ) as Record<string, string>;

    expect(placed.payment?.provider).toBe('liqpay');
    expect(placed.payment?.url).toBe('https://www.liqpay.ua/api/3/checkout');
    expect(payload.amount).toBe(
      `${Math.trunc(placed.order.totalUah / 100)}.${String(placed.order.totalUah % 100).padStart(2, '0')}`,
    );
    expect(payload.currency).toBe('UAH');
  });

  it('mints the hand-off again when the confirmation page is read', async () => {
    const id = await withCart(1);
    const placed = (
      await http()
        .post('/api/orders')
        .set('x-cart-session', id)
        .send(body())
        .expect(201)
    ).body as PlacedOrder;

    const read = (
      await http()
        .get(`/api/orders/by-token/${placed.confirmationToken}`)
        .expect(200)
    ).body as OrderByToken;

    expect(read.order.orderNumber).toBe(placed.order.orderNumber);
    expect(read.payment?.data).toBe(placed.payment?.data);
  });

  it('offers no hand-off once the order is cancelled', async () => {
    const id = await withCart(1);
    const placed = (
      await http()
        .post('/api/orders')
        .set('x-cart-session', id)
        .send(body())
        .expect(201)
    ).body as PlacedOrder;

    await appDataSource.query(
      `UPDATE orders."order" SET status = 'cancelled' WHERE confirmation_token = $1`,
      [placed.confirmationToken],
    );

    const read = (
      await http()
        .get(`/api/orders/by-token/${placed.confirmationToken}`)
        .expect(200)
    ).body as OrderByToken;

    expect(read.order.status).toBe('cancelled');
    expect(read.payment).toBeNull();
  });

  it('offers no hand-off once the hold has run out', async () => {
    const id = await withCart(1);
    const placed = (
      await http()
        .post('/api/orders')
        .set('x-cart-session', id)
        .send(body())
        .expect(201)
    ).body as PlacedOrder;

    await appDataSource.query(
      `UPDATE orders."order" SET reserved_until = now() - interval '1 minute' WHERE confirmation_token = $1`,
      [placed.confirmationToken],
    );

    const read = (
      await http()
        .get(`/api/orders/by-token/${placed.confirmationToken}`)
        .expect(200)
    ).body as OrderByToken;

    expect(read.payment).toBeNull();
  });
});
