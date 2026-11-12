import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import type {
  PaymentExceptionView,
  PlacedOrder,
} from '@art-mento/shared-types';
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

describe('admin payments', () => {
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

  beforeAll(async () => {
    await appDataSource.initialize();
    await appDataSource.query('TRUNCATE orders.payment_exception');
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

  const bearer = (role: string) =>
    `Bearer ${jwt.sign(
      { sub: 'admin-1', role, aud: 'api' },
      process.env.NEXTAUTH_SECRET as string,
      { algorithm: 'HS256', expiresIn: '60s' },
    )}`;

  it('refuses a request without an admin token', async () => {
    await http().get('/api/admin/payments/exceptions').expect(401);
    await http()
      .get('/api/admin/payments/exceptions')
      .set('authorization', bearer('customer'))
      .expect(403);
  });

  it('lists a payment for a cancelled order with its number and total', async () => {
    const order = await placeOrder();
    await appDataSource.query(
      `UPDATE orders."order" SET status = 'cancelled' WHERE id = $1`,
      [order.id],
    );
    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(callback({ order_id: order.id, amount: order.totalUah / 100 }))
      .expect(200);
    const rows = await appDataSource.query<{ order_number: string }[]>(
      'SELECT order_number FROM orders."order" WHERE id = $1',
      [order.id],
    );

    const response = await http()
      .get('/api/admin/payments/exceptions')
      .set('authorization', bearer('admin'))
      .expect(200);

    const views = response.body as PaymentExceptionView[];
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({
      provider: 'liqpay',
      orderNumber: rows[0].order_number,
      amountUah: order.totalUah,
      currency: 'UAH',
      reason: 'order_not_pending',
    });
    expect(typeof views[0].recordedAt).toBe('string');
  });
});
