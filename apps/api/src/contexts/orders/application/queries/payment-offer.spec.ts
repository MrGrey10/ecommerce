import type { OrderView, PaymentMethod } from '@art-mento/shared-types';
import type { PaymentRail } from '../../domain/ports/payment-rail.port';
import type { OrderReadModel } from './get-order-by-token.query';
import { PaymentOffer } from './payment-offer';

const PLACED_AT = new Date('2026-08-23T10:00:00.000Z');

const rail = (method: PaymentMethod, holdMinutes: number): PaymentRail => ({
  method,
  holdMinutes,
  start: () => Promise.reject(new Error('not under test')),
  release: () => Promise.resolve(),
});

const read = (
  over: { status?: OrderView['status']; reservedUntil?: Date } = {},
): OrderReadModel =>
  ({
    id: 'f4f1b7f4-2c2f-4a2e-8f1a-2b8f9c7d1e21',
    confirmationToken: 'token',
    reservedUntil: over.reservedUntil ?? new Date('2026-08-23T11:30:00.000Z'),
    view: {
      status: over.status ?? 'pending',
      placedAt: PLACED_AT.toISOString(),
    },
  }) as unknown as OrderReadModel;

const minutesAfterPlacement = (minutes: number): Date =>
  new Date(PLACED_AT.getTime() + minutes * 60_000);

describe('PaymentOffer.methods', () => {
  it('offers a rail that holds stock while its hold still fits the cap', () => {
    const offer = new PaymentOffer([rail('stripe', 30)]);

    expect(offer.methods(read(), minutesAfterPlacement(30))).toEqual([
      'stripe',
    ]);
  });

  it('withholds a rail whose hold would pass the cap', () => {
    const offer = new PaymentOffer([rail('stripe', 30)]);

    expect(offer.methods(read(), minutesAfterPlacement(31))).toEqual([]);
  });

  it('offers a rail with no hold of its own right up to the cap', () => {
    const offer = new PaymentOffer([rail('liqpay', 0)]);

    expect(offer.methods(read(), minutesAfterPlacement(31))).toEqual([
      'liqpay',
    ]);
  });

  it('offers nothing once the hold has expired', () => {
    const offer = new PaymentOffer([rail('liqpay', 0), rail('stripe', 30)]);
    const expired = read({ reservedUntil: minutesAfterPlacement(15) });

    expect(offer.methods(expired, minutesAfterPlacement(16))).toEqual([]);
  });

  it('offers nothing for an order that is not pending', () => {
    const offer = new PaymentOffer([rail('liqpay', 0)]);

    expect(
      offer.methods(read({ status: 'paid' }), minutesAfterPlacement(1)),
    ).toEqual([]);
  });

  it('keeps the order of PAYMENT_METHODS whatever order the rails were provided in', () => {
    const offer = new PaymentOffer([rail('stripe', 30), rail('liqpay', 0)]);

    expect(offer.methods(read(), minutesAfterPlacement(5))).toEqual([
      'liqpay',
      'stripe',
    ]);
  });
});
