import type { ConfigService } from '@nestjs/config';
import { LIQPAY_CHECKOUT_URL } from '@art-mento/shared-types';
import { ValidationFailedError } from '../../../../../system/errors/validation-failed.error';
import { LiqPayRail } from './liqpay.gateway';
import { decodePayload, encodePayload, signPayload } from './liqpay-signature';

const VALUES: Record<string, string> = {
  LIQPAY_PUBLIC_KEY: 'sandbox_i1234567890',
  LIQPAY_PRIVATE_KEY: 'sandbox_private_key_9f1d2c3b',
  LIQPAY_SANDBOX: 'true',
  WEB_URL: 'http://localhost:3200',
  API_PUBLIC_URL: 'https://tunnel.test',
};

const config = (over: Record<string, string> = {}): ConfigService => {
  const values = { ...VALUES, ...over };

  return {
    get: (key: string) => values[key],
    getOrThrow: (key: string) => {
      if (values[key] === undefined) {
        throw new Error(`${key} is missing`);
      }

      return values[key];
    },
  } as unknown as ConfigService;
};

const order = {
  orderId: 'f4f1b7f4-2c2f-4a2e-8f1a-2b8f9c7d1e21',
  orderNumber: 'AM-2026-0007',
  totalUah: 1063000,
  confirmationToken: '05378215-3258-408c-872d-8e5333570324',
};

const callback = (over: Record<string, unknown> = {}) => {
  const data = encodePayload({
    payment_id: 2109876543,
    status: 'sandbox',
    order_id: order.orderId,
    amount: 10630.0,
    currency: 'UAH',
    ...over,
  });

  return { data, signature: signPayload(VALUES.LIQPAY_PRIVATE_KEY, data) };
};

const handoffOf = async (rail: LiqPayRail) => {
  const started = await rail.start(order);

  if (started.method !== 'liqpay') {
    throw new Error('liqpay starts with a liqpay hand-off');
  }

  return started.handoff;
};

describe('LiqPayRail.start', () => {
  it('mints a hand-off the buyer can post to LiqPay', async () => {
    const handoff = await handoffOf(new LiqPayRail(config()));
    const payload = decodePayload(handoff.data) as Record<string, unknown>;

    expect(handoff.provider).toBe('liqpay');
    expect(handoff.url).toBe(LIQPAY_CHECKOUT_URL);
    expect(handoff.signature).toBe(
      signPayload(VALUES.LIQPAY_PRIVATE_KEY, handoff.data),
    );
    expect(payload).toMatchObject({
      version: 3,
      action: 'pay',
      amount: '10630.00',
      currency: 'UAH',
      order_id: order.orderId,
      public_key: VALUES.LIQPAY_PUBLIC_KEY,
    });
  });

  it('names the order by its uuid and never by its number, which is guessable', async () => {
    const handoff = await handoffOf(new LiqPayRail(config()));

    expect(handoff.data).not.toContain(
      Buffer.from('AM-2026-0007').toString('base64'),
    );
    expect(JSON.stringify(decodePayload(handoff.data))).not.toContain(
      '"order_id":"AM-2026-0007"',
    );
  });

  it('sends the buyer back to the confirmation page and the webhook to the public api', async () => {
    const payload = decodePayload(
      (await handoffOf(new LiqPayRail(config()))).data,
    ) as Record<string, string>;

    expect(payload.result_url).toBe(
      `http://localhost:3200/uk/order/${order.confirmationToken}?from=liqpay`,
    );
    expect(payload.server_url).toBe('https://tunnel.test/api/webhooks/liqpay');
  });

  it('marks the payload sandbox only while the sandbox flag is on', async () => {
    const on = decodePayload(
      (await handoffOf(new LiqPayRail(config()))).data,
    ) as Record<string, unknown>;
    const off = decodePayload(
      (await handoffOf(new LiqPayRail(config({ LIQPAY_SANDBOX: 'false' }))))
        .data,
    ) as Record<string, unknown>;

    expect(on.sandbox).toBe('1');
    expect(off.sandbox).toBeUndefined();
  });

  it('holds nothing of its own and has nothing to release', async () => {
    const rail = new LiqPayRail(config());

    expect(rail.holdMinutes).toBe(0);
    await expect(rail.release()).resolves.toBeUndefined();
  });
});

describe('LiqPayRail.verify', () => {
  it('accepts a callback it can prove LiqPay signed', () => {
    const verified = new LiqPayRail(config()).verify(callback());

    expect(verified.paid).toBe(true);
    expect(verified.orderId).toBe(order.orderId);
    expect(verified.reference).toBe('2109876543');
    expect(verified.amountUah).toBe(1063000);
    expect(verified.currency).toBe('UAH');
  });

  it('keys the event on the payment and its status together, so a reversal is not a duplicate', () => {
    const gateway = new LiqPayRail(config());

    expect(gateway.verify(callback({ status: 'success' })).eventId).toBe(
      '2109876543:success',
    );
    expect(gateway.verify(callback({ status: 'reversed' })).eventId).toBe(
      '2109876543:reversed',
    );
  });

  it('reads a failure as unpaid rather than refusing it', () => {
    const verified = new LiqPayRail(config()).verify(
      callback({ status: 'failure' }),
    );

    expect(verified.paid).toBe(false);
    expect(verified.providerStatus).toBe('failure');
  });

  it('reads wait_accept as unpaid: liqpay is still holding the funds', () => {
    const verified = new LiqPayRail(config()).verify(
      callback({ status: 'wait_accept' }),
    );

    expect(verified.paid).toBe(false);
    expect(verified.providerStatus).toBe('wait_accept');
  });

  it('drops sender and card fields, keeping only what an operator needs', () => {
    const verified = new LiqPayRail(config()).verify(
      callback({
        sender_card_mask2: '424242*4242',
        sender_first_name: 'Оксана',
        sender_last_name: 'Левченко',
        sender_phone: '+380671234567',
        ip: '203.0.113.7',
        liqpay_order_id: 'PY1234567890',
      }),
    );

    expect(verified.payload).toEqual({
      payment_id: 2109876543,
      status: 'sandbox',
      amount: 10630.0,
      currency: 'UAH',
      order_id: order.orderId,
      liqpay_order_id: 'PY1234567890',
    });
  });

  it('refuses a forged signature', () => {
    const forged = { ...callback(), signature: 'AAAAAAAAAAAAAAAAAAAAAAAAAAA=' };

    expect(() => new LiqPayRail(config()).verify(forged)).toThrow(
      ValidationFailedError,
    );
  });

  it('refuses a body with no data at all', () => {
    expect(() => new LiqPayRail(config()).verify({})).toThrow(
      ValidationFailedError,
    );
  });

  it('refuses data that is signed but not readable', () => {
    const data = 'not base64 json';

    expect(() =>
      new LiqPayRail(config()).verify({
        data,
        signature: signPayload(VALUES.LIQPAY_PRIVATE_KEY, data),
      }),
    ).toThrow(ValidationFailedError);
  });

  it('refuses a callback that names no order', () => {
    expect(() =>
      new LiqPayRail(config()).verify(callback({ order_id: 'not-a-uuid' })),
    ).toThrow(ValidationFailedError);
  });
});
