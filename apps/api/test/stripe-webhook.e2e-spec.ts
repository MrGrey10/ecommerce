import { STRIPE_E2E_WEBHOOK_SECRET, restoreStripeEnv } from './stripe-env';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import Stripe from 'stripe';
import type { PlacedOrder } from '@art-mento/shared-types';
import { AppModule } from '../src/app.module';
import { DomainErrorFilter } from '../src/system/http/domain-error.filter';
import appDataSource from '../src/database/data-source';
import { STRIPE_CLIENT } from '../src/contexts/orders/infrastructure/adapters/stripe/stripe-client';
import {
  createContentFixtures,
  type ContentFixtures,
} from './published-product.fixture';

describe('stripe webhook', () => {
  let app: INestApplication;
  let fixtures: ContentFixtures;
  let sku: string;
  let priceUah: number;

  const http = () => request(app.getHttpServer() as Server);

  const SECRET = STRIPE_E2E_WEBHOOK_SECRET;

  const post = (payload: string, signature?: string) =>
    http()
      .post('/api/webhooks/stripe')
      .set('content-type', 'application/json')
      .set(
        'stripe-signature',
        signature ??
          Stripe.webhooks.generateTestHeaderString({
            payload,
            secret: SECRET,
          }),
      )
      .send(payload);

  const completed = (
    id: string,
    object: Record<string, unknown>,
    type = 'checkout.session.completed',
  ) => JSON.stringify({ id, object: 'event', type, data: { object } });

  const session = (
    order: { id: string; totalUah: number },
    over: Record<string, unknown> = {},
  ) => ({
    id: `cs_test_${randomUUID()}`,
    object: 'checkout.session',
    payment_intent: `pi_${randomUUID()}`,
    amount_total: order.totalUah,
    currency: 'uah',
    payment_status: 'paid',
    metadata: { orderId: order.id },
    ...over,
  });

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
    })
      .overrideProvider(STRIPE_CLIENT)
      .useValue({
        checkout: { sessions: { create: jest.fn(), expire: jest.fn() } },
        webhooks: Stripe.webhooks,
      })
      .compile();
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
    restoreStripeEnv();
  });

  it('pays the order on a signed checkout.session.completed', async () => {
    const order = await placeOrder();
    const held = await stock();

    await post(completed('evt_1', session(order))).expect(200);

    const rows = await appDataSource.query<
      { status: string; payment_provider: string }[]
    >('SELECT status, payment_provider FROM orders."order" WHERE id = $1', [
      order.id,
    ]);
    expect(rows[0]).toEqual({ status: 'paid', payment_provider: 'stripe' });
    expect((await stock()).stock_count).toBe(held.stock_count - 1);
  });

  it('refuses a bad signature', async () => {
    const order = await placeOrder();
    const payload = completed('evt_bad', session(order));

    await post(payload, 't=1,v1=deadbeef').expect(400);

    expect(await statusOf(order.id)).toBe('pending');
    expect(await inboxCount(order.id)).toBe(0);
  });

  it('ignores a retried event', async () => {
    const order = await placeOrder();
    const payload = completed('evt_retry', session(order));

    await post(payload).expect(200);
    await post(payload).expect(200);

    expect(await inboxCount(order.id)).toBe(1);
  });

  it('pays once and records the other payment when two sessions of one order are paid at the same time', async () => {
    const order = await placeOrder();
    const held = await stock();
    const first = session(order);
    const second = session(order);

    const responses = await Promise.all([
      post(completed('evt_double_1', first)),
      post(completed('evt_double_2', second)),
    ]);

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(await statusOf(order.id)).toBe('paid');
    expect(await inboxCount(order.id)).toBe(2);
    expect(await stock()).toEqual({
      stock_count: held.stock_count - 1,
      reserved_count: held.reserved_count - 1,
    });

    const [paid] = await appDataSource.query<{ payment_reference: string }[]>(
      'SELECT payment_reference FROM orders."order" WHERE id = $1',
      [order.id],
    );
    const exceptions = await appDataSource.query<
      { reason: string; reference: string; amount_uah: number }[]
    >(
      'SELECT reason, reference, amount_uah FROM orders.payment_exception WHERE order_id = $1',
      [order.id],
    );
    const intents = [first.payment_intent, second.payment_intent];

    expect(exceptions).toHaveLength(1);
    expect(exceptions[0].reason).toBe('order_not_pending');
    expect(exceptions[0].amount_uah).toBe(order.totalUah);
    expect(intents).toContain(paid.payment_reference);
    expect(intents).toContain(exceptions[0].reference);
    expect(exceptions[0].reference).not.toBe(paid.payment_reference);
  });

  it('records a short amount as an exception', async () => {
    const order = await placeOrder();

    await post(
      completed(
        'evt_short',
        session(order, { amount_total: order.totalUah - 100 }),
      ),
    ).expect(200);

    expect(await statusOf(order.id)).toBe('pending');
    const exceptions = await exceptionsFor(order.id);
    expect(exceptions).toHaveLength(1);
    expect(exceptions[0]).toMatchObject({
      provider: 'stripe',
      reason: 'amount_mismatch',
    });
  });

  it('acknowledges an event it has no order for', async () => {
    const order = await placeOrder();

    await post(
      completed('evt_orphan', session(order, { metadata: {} })),
    ).expect(200);

    expect(await inboxCount(order.id)).toBe(0);
  });

  it('records a paid session naming an unknown order and answers 200', async () => {
    const orderId = randomUUID();

    await post(
      completed('evt_unknown_order', session({ id: orderId, totalUah: 1000 })),
    ).expect(200);

    const rows = await appDataSource.query<
      { provider: string; reason: string; order_id: string | null }[]
    >(
      `SELECT provider, reason, order_id FROM orders.payment_exception
       WHERE payload->>'orderId' = $1`,
      [orderId],
    );
    expect(rows).toEqual([
      { provider: 'stripe', reason: 'order_unknown', order_id: null },
    ]);
  });

  it('acknowledges other event types without acting', async () => {
    const order = await placeOrder();

    await post(
      completed('evt_other', session(order), 'payment_intent.succeeded'),
    ).expect(200);

    expect(await statusOf(order.id)).toBe('pending');
    expect(await inboxCount(order.id)).toBe(0);
  });
});
