import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { PlacedOrder } from '@art-mento/shared-types';
import { AppModule } from '../src/app.module';
import { DomainErrorFilter } from '../src/system/http/domain-error.filter';
import appDataSource from '../src/database/data-source';
import {
  encodePayload,
  signPayload,
} from '../src/contexts/orders/infrastructure/adapters/liqpay/liqpay-signature';
import {
  createContentFixtures,
  type ContentFixtures,
} from './published-product.fixture';

describe('liqpay webhook', () => {
  let app: INestApplication;
  let fixtures: ContentFixtures;
  let sku: string;
  let priceUah: number;

  const http = () => request(app.getHttpServer() as Server);

  const callback = (over: Record<string, unknown>) => {
    const data = encodePayload({
      payment_id: Math.floor(Math.random() * 1_000_000_000),
      status: 'success',
      currency: 'UAH',
      ...over,
    });

    return {
      data,
      signature: signPayload(process.env.LIQPAY_PRIVATE_KEY as string, data),
    };
  };

  const placeOrder = async (): Promise<{
    id: string;
    token: string;
    totalUah: number;
  }> => {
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

    const placed = response.body as PlacedOrder;
    const rows = await appDataSource.query<{ id: string }[]>(
      `SELECT id FROM orders."order" WHERE confirmation_token = $1`,
      [placed.confirmationToken],
    );

    return {
      id: rows[0].id,
      token: placed.confirmationToken,
      totalUah: placed.order.totalUah,
    };
  };

  const stock = async (): Promise<{
    stock_count: number;
    reserved_count: number;
  }> => {
    const rows = await appDataSource.query<
      { stock_count: number; reserved_count: number }[]
    >(
      'SELECT stock_count, reserved_count FROM inventory.stock_item WHERE sku = $1',
      [sku],
    );

    return rows[0];
  };

  const statusOf = async (id: string): Promise<string> => {
    const rows = await appDataSource.query<{ status: string }[]>(
      'SELECT status FROM orders."order" WHERE id = $1',
      [id],
    );

    return rows[0].status;
  };

  const inboxCount = async (id: string): Promise<number> => {
    const rows = await appDataSource.query<{ count: string }[]>(
      'SELECT count(*) FROM orders.processed_event WHERE order_id = $1',
      [id],
    );

    return Number(rows[0].count);
  };

  const exceptionsFor = async (
    id: string,
  ): Promise<{ provider: string; reason: string; amount_uah: number }[]> =>
    appDataSource.query(
      'SELECT provider, reason, amount_uah FROM orders.payment_exception WHERE order_id = $1 ORDER BY recorded_at',
      [id],
    );

  beforeAll(async () => {
    await appDataSource.initialize();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new DomainErrorFilter());
    await app.init();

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

  it('pays the order and turns the hold into a decrement', async () => {
    const order = await placeOrder();
    const held = await stock();

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(callback({ order_id: order.id, amount: order.totalUah / 100 }))
      .expect(200);

    const settled = await stock();

    expect(await statusOf(order.id)).toBe('paid');
    expect(settled.stock_count).toBe(held.stock_count - 1);
    expect(settled.reserved_count).toBe(held.reserved_count - 1);

    const reservations = await appDataSource.query<{ count: string }[]>(
      'SELECT count(*) FROM inventory.reservation WHERE order_id = $1',
      [order.id],
    );
    expect(Number(reservations[0].count)).toBe(0);

    const moves = await appDataSource.query<
      { to_status: string; actor: string }[]
    >(
      `SELECT to_status, actor FROM orders.order_event WHERE order_id = $1 ORDER BY created_at`,
      [order.id],
    );
    expect(moves.at(-1)).toMatchObject({ to_status: 'paid', actor: 'liqpay' });

    const paid = await appDataSource.query<{ payment_reference: string }[]>(
      'SELECT payment_reference FROM orders."order" WHERE id = $1',
      [order.id],
    );
    expect(paid[0].payment_reference).not.toBeNull();
  });

  it('writes order.paid to the outbox once the order is paid', async () => {
    const order = await placeOrder();

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(callback({ order_id: order.id, amount: order.totalUah / 100 }))
      .expect(200);

    const rows = await appDataSource.query<{ name: string }[]>(
      `SELECT name FROM system.outbox WHERE payload ->> 'orderId' = $1 AND name = 'order.paid'`,
      [order.id],
    );
    expect(rows).toHaveLength(1);
  });

  it('does nothing the second time the same callback arrives', async () => {
    const order = await placeOrder();
    const body = callback({ order_id: order.id, amount: order.totalUah / 100 });

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(body)
      .expect(200);
    const afterFirst = await stock();

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(body)
      .expect(200);

    expect(await stock()).toEqual(afterFirst);
    expect(await inboxCount(order.id)).toBe(1);
  });

  it('refuses a forged signature and records nothing', async () => {
    const order = await placeOrder();
    const body = callback({ order_id: order.id, amount: order.totalUah / 100 });

    const response = await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send({ ...body, signature: 'AAAAAAAAAAAAAAAAAAAAAAAAAAA=' })
      .expect(400);

    expect((response.body as { error: { code: string } }).error.code).toBe(
      'VALIDATION_FAILED',
    );
    expect(await statusOf(order.id)).toBe('pending');
    expect(await inboxCount(order.id)).toBe(0);
  });

  it('records an amount mismatch as an exception and leaves the order pending', async () => {
    const order = await placeOrder();
    const before = await stock();

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(
        callback({
          order_id: order.id,
          amount: order.totalUah / 100 - 1,
        }),
      )
      .expect(200);

    expect(await statusOf(order.id)).toBe('pending');
    const exceptions = await exceptionsFor(order.id);
    expect(exceptions).toHaveLength(1);
    expect(exceptions[0].reason).toBe('amount_mismatch');
    expect((await stock()).reserved_count).toBe(before.reserved_count);
  });

  it('records a callback in a currency that is not UAH as an exception', async () => {
    const order = await placeOrder();

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(
        callback({
          order_id: order.id,
          amount: order.totalUah / 100,
          currency: 'USD',
        }),
      )
      .expect(200);

    expect(await statusOf(order.id)).toBe('pending');
    expect((await exceptionsFor(order.id))[0].reason).toBe('amount_mismatch');
  });

  it('records a second successful payment for a paid order as an exception', async () => {
    const order = await placeOrder();
    const before = await stock();

    for (let attempt = 0; attempt < 2; attempt += 1) {
      await http()
        .post('/api/webhooks/liqpay')
        .type('form')
        .send(callback({ order_id: order.id, amount: order.totalUah / 100 }))
        .expect(200);
    }

    expect(await statusOf(order.id)).toBe('paid');
    const exceptions = await exceptionsFor(order.id);
    expect(exceptions).toHaveLength(1);
    expect(exceptions[0].reason).toBe('order_not_pending');
    expect((await stock()).stock_count).toBe(before.stock_count - 1);
  });

  it('records one exception for a retried callback', async () => {
    const order = await placeOrder();
    await appDataSource.query(
      `UPDATE orders."order" SET status = 'cancelled' WHERE id = $1`,
      [order.id],
    );
    const body = callback({ order_id: order.id, amount: order.totalUah / 100 });

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(body)
      .expect(200);
    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(body)
      .expect(200);

    expect(await exceptionsFor(order.id)).toHaveLength(1);
  });

  it('records a failed payment and leaves the order pending', async () => {
    const order = await placeOrder();

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(
        callback({
          order_id: order.id,
          amount: order.totalUah / 100,
          status: 'failure',
        }),
      )
      .expect(200);

    expect(await statusOf(order.id)).toBe('pending');
    expect(await inboxCount(order.id)).toBe(1);
  });

  it('records a payment for a cancelled order as an exception and answers 200', async () => {
    const order = await placeOrder();
    await appDataSource.query(
      `UPDATE orders."order" SET status = 'cancelled' WHERE id = $1`,
      [order.id],
    );
    const before = await stock();

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(callback({ order_id: order.id, amount: order.totalUah / 100 }))
      .expect(200);

    expect(await statusOf(order.id)).toBe('cancelled');
    expect(await inboxCount(order.id)).toBe(1);
    expect(await exceptionsFor(order.id)).toEqual([
      {
        provider: 'liqpay',
        reason: 'order_not_pending',
        amount_uah: order.totalUah,
      },
    ]);
    expect(await stock()).toEqual(before);
  });

  it('records a paid callback naming an unknown order and answers 200', async () => {
    const orderId = randomUUID();

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(callback({ order_id: orderId, amount: 100 }))
      .expect(200);

    expect(await inboxCount(orderId)).toBe(0);
    const rows = await appDataSource.query<
      { provider: string; reason: string; order_id: string | null }[]
    >(
      `SELECT provider, reason, order_id FROM orders.payment_exception
       WHERE payload->>'orderId' = $1`,
      [orderId],
    );
    expect(rows).toEqual([
      { provider: 'liqpay', reason: 'order_unknown', order_id: null },
    ]);
  });

  it('settles a payment that arrives twice with different event ids at once', async () => {
    const order = await placeOrder();
    const before = await stock();
    const paymentId = Math.floor(Math.random() * 1_000_000_000);

    await Promise.all([
      http()
        .post('/api/webhooks/liqpay')
        .type('form')
        .send(
          callback({
            order_id: order.id,
            amount: order.totalUah / 100,
            payment_id: paymentId,
            status: 'wait_accept',
          }),
        ),
      http()
        .post('/api/webhooks/liqpay')
        .type('form')
        .send(
          callback({
            order_id: order.id,
            amount: order.totalUah / 100,
            payment_id: paymentId,
            status: 'success',
          }),
        ),
    ]);

    const settled = await stock();
    expect(settled.stock_count).toBe(before.stock_count - 1);
    expect(settled.reserved_count).toBe(before.reserved_count - 1);

    const paidMoves = await appDataSource.query<{ count: string }[]>(
      `SELECT count(*) FROM orders.order_event WHERE order_id = $1 AND to_status = 'paid'`,
      [order.id],
    );
    expect(Number(paidMoves[0].count)).toBe(1);
  });

  it('pays once from a sequential wait_accept then success for the same payment', async () => {
    const order = await placeOrder();
    const before = await stock();
    const paymentId = Math.floor(Math.random() * 1_000_000_000);

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(
        callback({
          order_id: order.id,
          amount: order.totalUah / 100,
          payment_id: paymentId,
          status: 'wait_accept',
        }),
      )
      .expect(200);

    expect(await statusOf(order.id)).toBe('pending');

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(
        callback({
          order_id: order.id,
          amount: order.totalUah / 100,
          payment_id: paymentId,
          status: 'success',
        }),
      )
      .expect(200);

    const settled = await stock();
    expect(await statusOf(order.id)).toBe('paid');
    expect(settled.stock_count).toBe(before.stock_count - 1);
    expect(settled.reserved_count).toBe(before.reserved_count - 1);
    expect(await inboxCount(order.id)).toBe(2);

    const paidMoves = await appDataSource.query<{ count: string }[]>(
      `SELECT count(*) FROM orders.order_event WHERE order_id = $1 AND to_status = 'paid'`,
      [order.id],
    );
    expect(Number(paidMoves[0].count)).toBe(1);
  });

  it('records a reversed callback on an already-paid order without touching it', async () => {
    const order = await placeOrder();
    const paymentId = Math.floor(Math.random() * 1_000_000_000);

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(
        callback({
          order_id: order.id,
          amount: order.totalUah / 100,
          payment_id: paymentId,
          status: 'success',
        }),
      )
      .expect(200);

    const paidStock = await stock();

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(
        callback({
          order_id: order.id,
          amount: order.totalUah / 100,
          payment_id: paymentId,
          status: 'reversed',
        }),
      )
      .expect(200);

    expect(await statusOf(order.id)).toBe('paid');
    expect(await stock()).toEqual(paidStock);
    expect(await inboxCount(order.id)).toBe(2);
  });
});
