import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import {
  LIQPAY_CHECKOUT_URL,
  type OrderByToken,
  type PaymentStart,
  type PlacedOrder,
} from '@art-mento/shared-types';
import { AppModule } from '../src/app.module';
import { DomainErrorFilter } from '../src/system/http/domain-error.filter';
import { ReleaseExpiredReservationsJob } from '../src/contexts/orders/application/jobs/release-expired-reservations.job';
import appDataSource from '../src/database/data-source';
import {
  createContentFixtures,
  type ContentFixtures,
} from './published-product.fixture';

describe('start payment', () => {
  let app: INestApplication;
  let job: ReleaseExpiredReservationsJob;
  let fixtures: ContentFixtures;
  let sku: string;
  let priceUah: number;

  const http = () => request(app.getHttpServer() as Server);

  const placeOrder = async (): Promise<PlacedOrder> => {
    const session = randomUUID();
    await http()
      .post('/api/cart/items')
      .set('x-cart-session', session)
      .send({ sku, quantity: 1 })
      .expect(200);

    const response = await http()
      .post('/api/orders')
      .set('x-cart-session', session)
      .send({
        customerName: 'Оксана Левченко',
        customerPhone: '+380671234567',
        deliveryMethod: 'nova-poshta-branch',
        deliveryAddress: 'Київ, відділення 123',
        expectedTotalUah: priceUah + 8000,
        idempotencyKey: randomUUID(),
      })
      .expect(201);

    return response.body as PlacedOrder;
  };

  const reservedUntil = async (token: string): Promise<string> => {
    const rows = await appDataSource.query<{ reserved_until: Date }[]>(
      'SELECT reserved_until FROM orders."order" WHERE confirmation_token = $1',
      [token],
    );

    return rows[0].reserved_until.toISOString();
  };

  const start = (token: string, method: string) =>
    http()
      .post(`/api/orders/by-token/${token}/payment`)
      .send({ method, locale: 'uk' });

  beforeAll(async () => {
    await appDataSource.initialize();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new DomainErrorFilter());
    await app.init();
    job = moduleRef.get(ReleaseExpiredReservationsJob);

    fixtures = createContentFixtures(appDataSource);
    const product = await fixtures.publishedProduct();
    sku = product.sku;
    priceUah = product.priceUah;
    await appDataSource.query(
      'UPDATE inventory.stock_item SET stock_count = 20, reserved_count = 0 WHERE sku = $1',
      [sku],
    );
  });

  afterAll(async () => {
    await appDataSource.query('TRUNCATE orders."order" CASCADE');
    await appDataSource.query('TRUNCATE orders.order_number_seq');
    await appDataSource.query('TRUNCATE inventory.reservation');
    await fixtures.teardown();
    await app.close();
    await appDataSource.destroy();
  });

  it('offers liqpay on a fresh pending order', async () => {
    const placed = await placeOrder();

    const read = (
      await http()
        .get(`/api/orders/by-token/${placed.confirmationToken}`)
        .expect(200)
    ).body as OrderByToken;

    expect(read.methods).toEqual(['liqpay']);
  });

  it('starts liqpay without moving the hold', async () => {
    const placed = await placeOrder();
    const before = await reservedUntil(placed.confirmationToken);

    const response = await start(placed.confirmationToken, 'liqpay').expect(
      200,
    );
    const body = response.body as PaymentStart;

    expect(body.method).toBe('liqpay');
    expect(body.method === 'liqpay' && body.handoff.url).toBe(
      LIQPAY_CHECKOUT_URL,
    );
    expect(await reservedUntil(placed.confirmationToken)).toBe(before);
  });

  it('refuses a method that is not enabled', async () => {
    const placed = await placeOrder();

    const response = await start(placed.confirmationToken, 'stripe').expect(
      409,
    );

    expect((response.body as { error: { code: string } }).error.code).toBe(
      'CONFLICT',
    );
  });

  it('offers nothing once the order is cancelled', async () => {
    const placed = await placeOrder();
    await appDataSource.query(
      `UPDATE orders."order" SET reserved_until = now() - interval '1 minute'
       WHERE confirmation_token = $1`,
      [placed.confirmationToken],
    );
    await job.run();

    const read = (
      await http()
        .get(`/api/orders/by-token/${placed.confirmationToken}`)
        .expect(200)
    ).body as OrderByToken;

    expect(read.methods).toEqual([]);
    await start(placed.confirmationToken, 'liqpay').expect(409);
  });

  it('refuses an unknown token', async () => {
    await start(randomUUID(), 'liqpay').expect(404);
  });
});
