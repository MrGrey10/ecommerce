import { describe, expect, it } from 'vitest';
import { isSoldOut, stockLabelFor } from './stock';

const entry = (sku: string, available: number, isMadeToOrder = false) => ({
  sku,
  available,
  isMadeToOrder,
  priceUah: 4599000,
});

describe('stockLabelFor', () => {
  it('is checking while the request is still out', () => {
    expect(stockLabelFor({ stock: null, sku: 'AM-1' })).toBe('checking');
  });

  it('is unknown when the request failed, never out of stock', () => {
    expect(stockLabelFor({ stock: 'unknown', sku: 'AM-1' })).toBe('unknown');
  });

  it('is unknown when the answer carries no entry for this sku', () => {
    expect(stockLabelFor({ stock: [entry('AM-2', 4)], sku: 'AM-1' })).toBe('unknown');
  });

  it('is made to order regardless of count when the product is made to order', () => {
    expect(
      stockLabelFor({ stock: [entry('AM-1', 0)], sku: 'AM-1', madeToOrderDays: 14 }),
    ).toBe('madeToOrder');
  });

  it('is out of stock only on a real zero', () => {
    expect(stockLabelFor({ stock: [entry('AM-1', 0)], sku: 'AM-1' })).toBe('outOfStock');
  });

  it('warns when few are left', () => {
    expect(stockLabelFor({ stock: [entry('AM-1', 2)], sku: 'AM-1' })).toBe('lowStock');
  });

  it('is in stock when there is room', () => {
    expect(stockLabelFor({ stock: [entry('AM-1', 9)], sku: 'AM-1' })).toBe('inStock');
  });
});

describe('isSoldOut', () => {
  it('never sells out a variant whose stock is unknown', () => {
    expect(isSoldOut('unknown', 'AM-1')).toBe(false);
    expect(isSoldOut(null, 'AM-1')).toBe(false);
    expect(isSoldOut([entry('AM-2', 0)], 'AM-1')).toBe(false);
  });

  it('sells out a variant the api reports at zero', () => {
    expect(isSoldOut([entry('AM-1', 0)], 'AM-1')).toBe(true);
  });

  it('keeps a made-to-order variant buyable at zero', () => {
    expect(isSoldOut([entry('AM-1', 0, true)], 'AM-1')).toBe(false);
  });
});
