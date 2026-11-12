import { Order } from './order.aggregate';
import { InvalidTransitionError } from '../errors/invalid-transition.error';

const line = (
  over: Partial<{ sku: string; quantity: number; unitPriceUah: number }> = {},
) => ({
  sku: 'AM-RING-W-16',
  quantity: 2,
  unitPriceUah: 4599000,
  specSnapshot: { fineness: '585' },
  ...over,
});

const place = () =>
  Order.place({
    orderNumber: 'AM-2026-0001',
    channel: 'checkout',
    lines: [line()],
    shippingUah: 8000,
    deliveryMethod: 'nova-poshta-branch',
    deliveryAddress: 'Київ, відділення 123',
    customerName: 'Оксана Левченко',
    customerPhone: '+380671234567',
    reservedUntil: new Date('2026-08-23T10:15:00.000Z'),
    placedAt: new Date('2026-08-23T10:00:00.000Z'),
    idempotencyKey: '3f1a6c1e-6f9a-4a1e-9a0a-2b8f9c7d1e21',
  });

describe('Order', () => {
  it('starts pending and totals its lines plus shipping', () => {
    const order = place();
    const props = order.toProps();

    expect(props.status).toBe('pending');
    expect(props.subtotalUah).toBe(9198000);
    expect(props.shippingUah).toBe(8000);
    expect(props.totalUah).toBe(9206000);
  });

  it('raises order.placed once, carrying the number and the skus', () => {
    const events = place().pullEvents();

    expect(events).toHaveLength(1);
    expect(events[0].name).toBe('order.placed');
    expect(events[0].payload).toMatchObject({
      orderNumber: 'AM-2026-0001',
      skus: ['AM-RING-W-16'],
    });
  });

  it('refuses an order with no lines, because there is nothing to sell', () => {
    expect(() =>
      Order.place({ ...place().toProps(), lines: [] } as never),
    ).toThrow();
  });

  it('records a transition when it is paid', () => {
    const order = place();

    order.pay('liqpay-123', 'liqpay');

    expect(order.toProps().status).toBe('paid');
    expect(order.transitions).toEqual([
      { from: 'pending', to: 'paid', actor: 'liqpay', reason: null },
    ]);
  });

  it('refuses to be paid twice', () => {
    const order = place();
    order.pay('liqpay-123', 'liqpay');

    expect(() => order.pay('liqpay-123', 'liqpay')).toThrow(
      InvalidTransitionError,
    );
  });

  it('cancels a pending order with a reason', () => {
    const order = place();

    order.cancel('reservation expired', 'sweep');

    expect(order.toProps().status).toBe('cancelled');
    expect(order.transitions).toEqual([
      {
        from: 'pending',
        to: 'cancelled',
        actor: 'sweep',
        reason: 'reservation expired',
      },
    ]);
  });

  it('refuses to pay an order the sweep already cancelled', () => {
    const order = place();
    order.cancel('reservation expired', 'sweep');

    expect(() => order.pay('liqpay-123', 'liqpay')).toThrow(
      InvalidTransitionError,
    );
  });

  it('keeps the payment reference it was paid with', () => {
    const order = place();

    order.pay('liqpay-123', 'liqpay');

    expect(order.toProps().paymentReference).toBe('liqpay-123');
    expect(order.toProps().paymentProvider).toBe('liqpay');
  });

  it('raises order.paid with the reference an operator can look up', () => {
    const order = place();
    order.pullEvents();

    order.pay('2109876543', 'liqpay');
    const events = order.pullEvents();

    expect(events).toHaveLength(1);
    expect(events[0].name).toBe('order.paid');
    expect(events[0].payload).toMatchObject({
      orderNumber: 'AM-2026-0001',
      provider: 'liqpay',
      reference: '2109876543',
      totalUah: 9206000,
    });
  });

  it('raises nothing when a payment lands on an order the sweep already cancelled', () => {
    const order = place();
    order.cancel('reservation expired', 'sweep');
    order.pullEvents();

    expect(() => order.pay('2109876543', 'liqpay')).toThrow(
      InvalidTransitionError,
    );
    expect(order.pullEvents()).toHaveLength(0);
  });

  it('extends a pending hold to the time asked for', () => {
    const order = place();
    expect(
      order.extendHold(new Date('2026-08-23T10:30:00.000Z')).toISOString(),
    ).toBe('2026-08-23T10:30:00.000Z');
    expect(order.toProps().reservedUntil.toISOString()).toBe(
      '2026-08-23T10:30:00.000Z',
    );
  });

  it('never shortens a hold', () => {
    const order = place();
    expect(
      order.extendHold(new Date('2026-08-23T10:05:00.000Z')).toISOString(),
    ).toBe('2026-08-23T10:15:00.000Z');
  });

  it('caps a hold at an hour after placement', () => {
    const order = place();
    expect(
      order.extendHold(new Date('2026-08-23T12:00:00.000Z')).toISOString(),
    ).toBe('2026-08-23T11:00:00.000Z');
    expect(order.holdCap().toISOString()).toBe('2026-08-23T11:00:00.000Z');
  });

  it('refuses to extend the hold of an order that is not pending', () => {
    const order = place();
    order.cancel('reservation expired', 'sweep');
    expect(() =>
      order.extendHold(new Date('2026-08-23T10:30:00.000Z')),
    ).toThrow(InvalidTransitionError);
  });
});
