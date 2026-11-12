import type { ConfigService } from '@nestjs/config';
import type { DataSource } from 'typeorm';
import { ValidationFailedError } from '../../../../../system/errors/validation-failed.error';
import type { StripeClient } from './stripe-client';
import { StripeRail } from './stripe.rail';

const ORDER_ID = '0b9a7a8e-5d3e-4f0e-9f57-6a0c1c1b2d3e';
const SECRET = 'whsec_test_secret';
const VALUES: Record<string, string> = {
  WEB_URL: 'http://localhost:3200',
  STRIPE_WEBHOOK_SECRET: SECRET,
};

const config = {
  getOrThrow: (key: string) => VALUES[key],
} as unknown as ConfigService;

const checkout = {
  orderId: ORDER_ID,
  orderNumber: 'AM-000042',
  totalUah: 123400,
  confirmationToken: 'tok-123',
};

const build = (expire: jest.Mock = jest.fn().mockResolvedValue({})) => {
  const create = jest.fn().mockResolvedValue({
    id: 'cs_test_1',
    url: 'https://checkout.stripe.test/1',
  });
  const constructEvent = jest.fn();
  const client = {
    checkout: { sessions: { create, expire } },
    webhooks: { constructEvent },
  } as unknown as StripeClient;
  const open: { reference: string; released: boolean }[] = [];
  const query = jest.fn((sql: string, params: unknown[]) => {
    if (sql.startsWith('INSERT')) {
      open.push({ reference: params[2] as string, released: false });
      return Promise.resolve([]);
    }
    if (sql.startsWith('SELECT')) {
      return Promise.resolve(
        open
          .filter((row) => !row.released)
          .map((row) => ({ reference: row.reference })),
      );
    }
    open.forEach((row) => {
      if (row.reference === params[0]) row.released = true;
    });
    return Promise.resolve([]);
  });
  const dataSource = { manager: { query } } as unknown as DataSource;

  return {
    rail: new StripeRail(config, client, dataSource),
    create,
    expire,
    query,
    constructEvent,
  };
};

const event = (
  over: Record<string, unknown> = {},
  type = 'checkout.session.completed',
) => ({
  id: 'evt_1',
  type,
  data: {
    object: {
      id: 'cs_test_1',
      payment_intent: 'pi_1',
      amount_total: 123400,
      currency: 'uah',
      payment_status: 'paid',
      metadata: { orderId: ORDER_ID },
      customer_email: 'leak@example.com',
      ...over,
    },
  },
});

describe('StripeRail', () => {
  it('holds the stock for thirty-one minutes', () => {
    expect(build().rail.holdMinutes).toBe(31);
  });

  it('creates a checkout session with the exact parameters and records the attempt', async () => {
    const { rail, create, query } = build();
    const holdUntil = new Date('2026-11-12T10:30:00.000Z');

    const started = await rail.start(checkout, holdUntil, 'en');

    expect(started).toEqual({
      method: 'stripe',
      url: 'https://checkout.stripe.test/1',
    });
    expect(create).toHaveBeenCalledWith({
      mode: 'payment',
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'uah',
            unit_amount: 123400,
            product_data: { name: 'Art Mento AM-000042' },
          },
        },
      ],
      client_reference_id: ORDER_ID,
      metadata: { orderId: ORDER_ID },
      payment_intent_data: { metadata: { orderId: ORDER_ID } },
      expires_at: Math.floor(holdUntil.getTime() / 1000),
      success_url: 'http://localhost:3200/en/order/tok-123?from=stripe',
      cancel_url: 'http://localhost:3200/en/order/tok-123?from=stripe',
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO orders.payment_attempt'),
      [ORDER_ID, 'stripe', 'cs_test_1', holdUntil],
    );
  });

  it('expires every open session on release and marks it released', async () => {
    const { rail, expire } = build();
    await rail.start(checkout, new Date(Date.now() + 60_000), 'uk');

    await rail.release(ORDER_ID);
    await rail.release(ORDER_ID);

    expect(expire).toHaveBeenCalledTimes(1);
    expect(expire).toHaveBeenCalledWith('cs_test_1');
  });

  it('resolves release even when stripe refuses to expire the session', async () => {
    const { rail, expire } = build(
      jest.fn().mockRejectedValue(new Error('boom')),
    );
    await rail.start(checkout, new Date(Date.now() + 60_000), 'uk');

    await expect(rail.release(ORDER_ID)).resolves.toBeUndefined();
    expect(expire).toHaveBeenCalled();
  });

  it('verifies a paid checkout session and keeps a whitelisted payload', () => {
    const { rail, constructEvent } = build();
    constructEvent.mockReturnValue(event());

    const verified = rail.verify(Buffer.from('{}'), 'sig');

    expect(constructEvent).toHaveBeenCalledWith(
      Buffer.from('{}'),
      'sig',
      SECRET,
    );
    expect(verified).toEqual({
      eventId: 'evt_1',
      orderId: ORDER_ID,
      reference: 'pi_1',
      paid: true,
      providerStatus: 'paid',
      amountUah: 123400,
      currency: 'UAH',
      payload: {
        session_id: 'cs_test_1',
        payment_intent: 'pi_1',
        amount_total: 123400,
        currency: 'uah',
        payment_status: 'paid',
      },
    });
  });

  it('ignores an event type that is not a completed checkout', () => {
    const { rail, constructEvent } = build();
    constructEvent.mockReturnValue(event({}, 'payment_intent.succeeded'));

    expect(rail.verify(Buffer.from('{}'), 'sig')).toBeNull();
  });

  it('ignores a session that is not paid', () => {
    const { rail, constructEvent } = build();
    constructEvent.mockReturnValue(event({ payment_status: 'unpaid' }));

    expect(rail.verify(Buffer.from('{}'), 'sig')).toBeNull();
  });

  it('ignores a session without our order id', () => {
    const { rail, constructEvent } = build();
    constructEvent.mockReturnValue(event({ metadata: {} }));

    expect(rail.verify(Buffer.from('{}'), 'sig')).toBeNull();
  });

  it('refuses a bad signature with a validation error', () => {
    const { rail, constructEvent } = build();
    constructEvent.mockImplementation(() => {
      throw new Error('No signatures found');
    });

    expect(() => rail.verify(Buffer.from('{}'), 'sig')).toThrow(
      ValidationFailedError,
    );
  });
});
