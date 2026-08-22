import { CART_MAX_LINES, CART_MAX_QUANTITY, cartLineInputSchema, cartQuantitySchema } from './cart';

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
