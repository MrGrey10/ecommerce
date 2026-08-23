import {
  DELIVERY_METHODS,
  ORDER_RESERVATION_MINUTES,
  deliveryMethodSchema,
  orderStatusSchema,
  placeOrderInputSchema,
} from './orders';

const input = (over: Record<string, unknown> = {}) => ({
  customerName: 'Оксана Левченко',
  customerPhone: '+380671234567',
  deliveryMethod: 'nova-poshta-branch',
  deliveryAddress: 'Київ, відділення 123',
  expectedTotalUah: 4679000,
  idempotencyKey: '3f1a6c1e-6f9a-4a1e-9a0a-2b8f9c7d1e21',
  ...over,
});

describe('placeOrderInputSchema', () => {
  it('accepts what the checkout form collects', () => {
    expect(placeOrderInputSchema.parse(input())).toEqual(input());
  });

  it('refuses a missing phone, because an operator has to be able to call back', () => {
    expect(placeOrderInputSchema.safeParse(input({ customerPhone: '' })).success).toBe(false);
  });

  it('refuses a phone that is not a Ukrainian mobile number', () => {
    expect(placeOrderInputSchema.safeParse(input({ customerPhone: '0671234567' })).success).toBe(
      false,
    );
  });

  it('accepts an absent email but refuses a malformed one', () => {
    expect(placeOrderInputSchema.safeParse(input({ customerEmail: undefined })).success).toBe(true);
    expect(placeOrderInputSchema.safeParse(input({ customerEmail: 'not-an-email' })).success).toBe(
      false,
    );
  });

  it('refuses a delivery method it does not price', () => {
    expect(placeOrderInputSchema.safeParse(input({ deliveryMethod: 'drone' })).success).toBe(false);
  });

  it('refuses a fractional expected total, because money is kopiyky', () => {
    expect(placeOrderInputSchema.safeParse(input({ expectedTotalUah: 4679000.5 })).success).toBe(
      false,
    );
  });

  it('refuses an idempotency key that is not a uuid', () => {
    expect(placeOrderInputSchema.safeParse(input({ idempotencyKey: 'abc' })).success).toBe(false);
  });

  it('prices every delivery method in whole kopiyky', () => {
    const methods = Object.values(DELIVERY_METHODS);

    expect(methods.length).toBeGreaterThan(0);
    methods.forEach((method) => expect(Number.isInteger(method.priceUah)).toBe(true));
  });

  it('knows the statuses an order can hold', () => {
    expect(orderStatusSchema.safeParse('pending').success).toBe(true);
    expect(orderStatusSchema.safeParse('paid').success).toBe(true);
    expect(orderStatusSchema.safeParse('abandoned').success).toBe(false);
  });

  it('holds a reservation for fifteen minutes', () => {
    expect(ORDER_RESERVATION_MINUTES).toBe(15);
  });

  it('names each delivery method in both locales', () => {
    Object.keys(DELIVERY_METHODS).forEach((key) => {
      expect(deliveryMethodSchema.safeParse(key).success).toBe(true);
    });
  });
});
