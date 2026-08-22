import {
  CART_MAX_LINES,
  CART_MAX_QUANTITY,
  cartLineInputSchema,
  cartQuantitySchema,
  cartSessionIdSchema,
} from './cart';

describe('cartLineInputSchema', () => {
  it('accepts a sku and a quantity', () => {
    expect(cartLineInputSchema.parse({ sku: 'AM-RING-W-16', quantity: 2 })).toEqual({
      sku: 'AM-RING-W-16',
      quantity: 2,
    });
  });

  it('refuses a quantity below one, because removing a line is a delete', () => {
    expect(cartLineInputSchema.safeParse({ sku: 'AM-RING-W-16', quantity: 0 }).success).toBe(false);
  });

  it('refuses a fractional quantity', () => {
    expect(cartLineInputSchema.safeParse({ sku: 'AM-RING-W-16', quantity: 1.5 }).success).toBe(false);
  });

  it('refuses more than the per-line cap', () => {
    expect(
      cartLineInputSchema.safeParse({ sku: 'AM-RING-W-16', quantity: CART_MAX_QUANTITY + 1 }).success,
    ).toBe(false);
  });

  it('refuses a sku the catalog could never mint', () => {
    expect(cartLineInputSchema.safeParse({ sku: 'am', quantity: 1 }).success).toBe(false);
  });

  it('caps distinct lines at twenty', () => {
    expect(CART_MAX_LINES).toBe(20);
  });

  it('shares one quantity rule with the patch route', () => {
    expect(cartQuantitySchema.safeParse(10).success).toBe(true);
    expect(cartQuantitySchema.safeParse(11).success).toBe(false);
  });
});

describe('cartSessionIdSchema', () => {
  it('accepts a uuid, which is all the proxy ever mints', () => {
    expect(cartSessionIdSchema.safeParse('3f2b9c3e-8a1d-4f6b-9c2e-1d5a7b3c9e01').success).toBe(
      true,
    );
  });

  it('refuses a session id nobody minted, so it cannot become a redis key', () => {
    expect(cartSessionIdSchema.safeParse('e2e-abc123').success).toBe(false);
    expect(cartSessionIdSchema.safeParse('').success).toBe(false);
    expect(cartSessionIdSchema.safeParse('  ').success).toBe(false);
    expect(cartSessionIdSchema.safeParse('a'.repeat(4096)).success).toBe(false);
  });
});
