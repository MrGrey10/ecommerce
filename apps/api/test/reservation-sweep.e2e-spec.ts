import { randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import type { OrderByToken, PlacedOrder } from '@art-mento/shared-types';
import { AppModule } from '../src/app.module';
import { DomainErrorFilter } from '../src/system/http/domain-error.filter';
import { ReleaseExpiredReservationsJob } from '../src/contexts/orders/application/jobs/release-expired-reservations.job';
import type { EntityManager } from 'typeorm';
import {
  ORDER_REPOSITORIES,
  type OrderRepository,
  type OrderRepositoryFactory,
} from '../src/contexts/orders/domain/repositories/order.repository';
import appDataSource from '../src/database/data-source';
import {
  createContentFixtures,
  type ContentFixtures,
} from './published-product.fixture';

describe('reservation sweep', () => {
  let app: INestApplication;
  let moduleRef: TestingModule;
  let job: ReleaseExpiredReservationsJob;
  let fixtures: ContentFixtures;
  let sku: string;
  let priceUah: number;

  const http = () => request(app.getHttpServer() as Server);

  const placeOrder = async (): Promise<PlacedOrder> => {
    const id = randomUUID();
    await http()
      .post('/api/cart/items')
      .set('x-cart-session', id)
      .send({ sku, quantity: 2 })
      .expect(200);

    const response = await http()
      .post('/api/orders')
      .set('x-cart-session', id)
      .send({
        customerName: 'Оксана Левченко',
        customerPhone: '+380671234567',
        deliveryMethod: 'ukrposhta',
        deliveryAddress: 'Київ, відділення 1',
        expectedTotalUah: priceUah * 2 + 5500,
        idempotencyKey: randomUUID(),
      })
      .expect(201);

    return response.body as PlacedOrder;
  };

  const reservedCount = async (): Promise<number> => {
    const rows = await appDataSource.query<{ reserved_count: number }[]>(
      'SELECT reserved_count FROM inventory.stock_item WHERE sku = $1',
      [sku],
    );

    return rows[0].reserved_count;
  };

  beforeAll(async () => {
    await appDataSource.initialize();
    moduleRef = await Test.createTestingModule({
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
      'UPDATE inventory.stock_item SET stock_count = 9 WHERE sku = $1',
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

  it('leaves a fresh order alone', async () => {
    await placeOrder();

    expect(await job.run()).toBe(0);
    expect(await reservedCount()).toBe(2);
  });

  it('gives the stock back and cancels the order once the hold runs out', async () => {
    const placed = await placeOrder();
    await appDataSource.query(
      `UPDATE orders."order" SET reserved_until = now() - interval '1 minute'
       WHERE order_number = $1`,
      [placed.order.orderNumber],
    );
    const before = await reservedCount();

    expect(await job.run()).toBe(1);

    expect(await reservedCount()).toBe(before - 2);

    const found = await http()
      .get(`/api/orders/by-token/${placed.confirmationToken}`)
      .expect(200);
    expect((found.body as OrderByToken).order.status).toBe('cancelled');
  });

  it('writes the reason an operator will need', async () => {
    const placed = await placeOrder();
    await appDataSource.query(
      `UPDATE orders."order" SET reserved_until = now() - interval '1 minute'
       WHERE order_number = $1`,
      [placed.order.orderNumber],
    );

    await job.run();

    const rows = await appDataSource.query<{ actor: string; reason: string }[]>(
      `SELECT e.actor, e.reason FROM orders.order_event e
       JOIN orders."order" o ON o.id = e.order_id
       WHERE o.order_number = $1 AND e.to_status = 'cancelled'`,
      [placed.order.orderNumber],
    );

    expect(rows[0]).toEqual({ actor: 'sweep', reason: 'reservation expired' });
  });

  it('leaves an order alone when its hold was extended after it was selected', async () => {
    const placed = await placeOrder();
    const before = await reservedCount();
    const rows = await appDataSource.query<{ id: string }[]>(
      'SELECT id FROM orders."order" WHERE order_number = $1',
      [placed.order.orderNumber],
    );
    const factory =
      moduleRef.get<OrderRepositoryFactory<EntityManager>>(ORDER_REPOSITORIES);
    const real = factory.forScope.bind(factory);
    jest.spyOn(factory, 'forScope').mockImplementationOnce((scope) =>
      Object.assign(Object.create(real(scope)) as OrderRepository, {
        findExpired: () => Promise.resolve([rows[0].id]),
      }),
    );

    expect(await job.run()).toBe(0);

    expect(await reservedCount()).toBe(before);
    const found = await http()
      .get(`/api/orders/by-token/${placed.confirmationToken}`)
      .expect(200);
    expect((found.body as OrderByToken).order.status).toBe('pending');
  });

  it('is safe to run when nothing has expired', async () => {
    expect(await job.run()).toBe(0);
  });
});
