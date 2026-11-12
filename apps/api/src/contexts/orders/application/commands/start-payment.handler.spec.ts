import type { DataSource, EntityManager } from 'typeorm';
import type { PaymentStart } from '@art-mento/shared-types';
import { Order } from '../../domain/entities/order.aggregate';
import type { PaymentRail } from '../../domain/ports/payment-rail.port';
import type {
  OrderRepository,
  OrderRepositoryFactory,
} from '../../domain/repositories/order.repository';
import type { GetOrderByTokenQuery } from '../queries/get-order-by-token.query';
import { PaymentOffer } from '../queries/payment-offer';
import { StartPaymentHandler } from './start-payment.handler';

const placedAt = new Date('2026-08-23T10:00:00.000Z');

const place = (reservedUntil = new Date('2026-08-23T10:15:00.000Z')) =>
  Order.place({
    orderNumber: 'AM-2026-0001',
    channel: 'checkout',
    lines: [
      {
        sku: 'AM-RING-W-16',
        quantity: 1,
        unitPriceUah: 4599000,
        specSnapshot: {},
      },
    ],
    shippingUah: 8000,
    deliveryMethod: 'nova-poshta-branch',
    deliveryAddress: 'Київ, відділення 123',
    customerName: 'Оксана Левченко',
    customerPhone: '+380671234567',
    reservedUntil,
    placedAt,
    idempotencyKey: '3f1a6c1e-6f9a-4a1e-9a0a-2b8f9c7d1e21',
  });

const setup = (locked?: Order) => {
  const order = place();
  const calls: string[] = [];
  const saved: Date[] = [];
  const stripe: PaymentRail = {
    method: 'stripe',
    holdMinutes: 30,
    release: () => {
      calls.push('release:stripe');
      return Promise.resolve();
    },
    start: (_order, holdUntil) => {
      calls.push(`start:${holdUntil.toISOString()}`);
      return Promise.resolve({ method: 'stripe', url: 'https://pay.test' });
    },
  };
  const liqpay: PaymentRail = {
    method: 'liqpay',
    holdMinutes: 0,
    release: () => {
      calls.push('release:liqpay');
      return Promise.resolve();
    },
    start: () => Promise.reject(new Error('not under test')),
  };
  const rails = [liqpay, stripe];
  const repository = {
    findById: () => Promise.resolve(locked ?? order),
    save: (saving: Order) => {
      saved.push(saving.toProps().reservedUntil);
      return Promise.resolve();
    },
  } as unknown as OrderRepository;
  const handler = new StartPaymentHandler(
    {
      transaction: (work: (manager: EntityManager) => Promise<unknown>) =>
        work({} as EntityManager),
    } as unknown as DataSource,
    { forScope: () => repository } as OrderRepositoryFactory<EntityManager>,
    rails,
    {
      execute: () =>
        Promise.resolve({
          id: order.id,
          confirmationToken: 'token',
          reservedUntil: order.toProps().reservedUntil,
          view: {
            status: 'pending',
            orderNumber: 'AM-2026-0001',
            totalUah: 4607000,
            placedAt: placedAt.toISOString(),
          },
        }),
    } as unknown as GetOrderByTokenQuery,
    new PaymentOffer(rails),
  );

  return { handler, order, calls, saved };
};

describe('StartPaymentHandler', () => {
  it('moves the hold out by the rail hold and starts the rail with the new time', async () => {
    const { handler, order, saved, calls } = setup();

    const started: PaymentStart = await handler.execute(
      'token',
      { method: 'stripe', locale: 'en' },
      new Date('2026-08-23T10:10:00.000Z'),
    );

    expect(started).toEqual({ method: 'stripe', url: 'https://pay.test' });
    expect(order.toProps().reservedUntil.toISOString()).toBe(
      '2026-08-23T10:40:00.000Z',
    );
    expect(saved.map((until) => until.toISOString())).toEqual([
      '2026-08-23T10:40:00.000Z',
    ]);
    expect(calls).toContain('start:2026-08-23T10:40:00.000Z');
  });

  it('releases every enabled rail before it starts the chosen one', async () => {
    const { handler, calls } = setup();

    await handler.execute(
      'token',
      { method: 'stripe', locale: 'uk' },
      new Date('2026-08-23T10:10:00.000Z'),
    );

    expect(calls.slice(0, 2).sort()).toEqual([
      'release:liqpay',
      'release:stripe',
    ]);
    expect(calls[2]).toMatch(/^start:/);
  });

  it('refuses a start after the hold has expired and leaves the hold alone', async () => {
    const { handler, order, saved } = setup();

    await expect(
      handler.execute(
        'token',
        { method: 'stripe', locale: 'uk' },
        new Date('2026-08-23T10:16:00.000Z'),
      ),
    ).rejects.toThrow('not available');
    expect(saved).toEqual([]);
    expect(order.toProps().reservedUntil.toISOString()).toBe(
      '2026-08-23T10:15:00.000Z',
    );
  });

  it('refuses to revive a hold that expired after the offer was read', async () => {
    const lapsed = place(new Date('2026-08-23T10:05:00.000Z'));
    const { handler, saved } = setup(lapsed);

    await expect(
      handler.execute(
        'token',
        { method: 'stripe', locale: 'uk' },
        new Date('2026-08-23T10:10:00.000Z'),
      ),
    ).rejects.toThrow('not available');
    expect(saved).toEqual([]);
  });

  it('refuses to start a payment on an order that is no longer pending', async () => {
    const cancelled = place();
    cancelled.cancel('reservation expired', 'sweep');
    const { handler, saved } = setup(cancelled);

    await expect(
      handler.execute(
        'token',
        { method: 'stripe', locale: 'uk' },
        new Date('2026-08-23T10:10:00.000Z'),
      ),
    ).rejects.toThrow('not available');
    expect(saved).toEqual([]);
  });
});
