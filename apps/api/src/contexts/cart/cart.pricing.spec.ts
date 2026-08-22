import type { PricedLine } from '../catalog/public-api';
import type { StoredCart } from './domain/ports/cart-store.port';
import { priceCart } from './cart.pricing';

const priced = (over: Partial<PricedLine> = {}): PricedLine => ({
  sku: 'AM-1',
  slug: 'diamond-ring',
  name: { uk: 'Каблучка', en: 'Ring' },
  metalColor: 'white',
  size: '16',
  priceUah: 4599000,
  madeToOrderDays: null,
  image: null,
  available: 5,
  isMadeToOrder: false,
  ...over,
});

const stored = (lines: StoredCart['lines']): StoredCart => ({
  lines,
  updatedAt: '2026-08-22T10:00:00.000Z',
});

describe('priceCart', () => {
  it('answers an empty cart with a zero total', () => {
    const view = priceCart(stored([]), []);

    expect(view.lines).toEqual([]);
    expect(view.itemCount).toBe(0);
    expect(view.subtotalUah).toBe(0);
    expect(view.checkoutReady).toBe(false);
  });

  it('multiplies quantity by the live price', () => {
    const view = priceCart(
      stored([
        { sku: 'AM-1', quantity: 3, addedPriceUah: 4599000, addedAt: 'x' },
      ]),
      [priced()],
    );

    expect(view.lines[0].lineTotalUah).toBe(13_797_000);
    expect(view.subtotalUah).toBe(13_797_000);
    expect(view.itemCount).toBe(3);
  });

  it('counts items by quantity, not by line', () => {
    const view = priceCart(
      stored([
        { sku: 'AM-1', quantity: 2, addedPriceUah: 4599000, addedAt: 'x' },
        { sku: 'AM-2', quantity: 3, addedPriceUah: 100000, addedAt: 'x' },
      ]),
      [priced(), priced({ sku: 'AM-2', priceUah: 100000 })],
    );

    expect(view.itemCount).toBe(5);
  });

  it('charges the live price and flags a change', () => {
    const view = priceCart(
      stored([
        { sku: 'AM-1', quantity: 1, addedPriceUah: 4000000, addedAt: 'x' },
      ]),
      [priced({ priceUah: 4599000 })],
    );

    expect(view.lines[0].unitPriceUah).toBe(4599000);
    expect(view.lines[0].priceChanged).toBe(true);
    expect(view.issues).toEqual([{ sku: 'AM-1', kind: 'price-changed' }]);
  });

  it('lets a changed price through to checkout', () => {
    const view = priceCart(
      stored([
        { sku: 'AM-1', quantity: 1, addedPriceUah: 4000000, addedAt: 'x' },
      ]),
      [priced({ priceUah: 4599000 })],
    );

    expect(view.checkoutReady).toBe(true);
  });

  it('flags a line the catalog no longer publishes and blocks checkout', () => {
    const view = priceCart(
      stored([
        { sku: 'AM-GONE', quantity: 1, addedPriceUah: 100000, addedAt: 'x' },
      ]),
      [],
    );

    expect(view.lines[0].availability).toBe('unavailable');
    expect(view.lines[0].unitPriceUah).toBe(0);
    expect(view.issues).toEqual([{ sku: 'AM-GONE', kind: 'unavailable' }]);
    expect(view.checkoutReady).toBe(false);
  });

  it('flags a quantity above the stock without changing it', () => {
    const view = priceCart(
      stored([
        { sku: 'AM-1', quantity: 4, addedPriceUah: 4599000, addedAt: 'x' },
      ]),
      [priced({ available: 2 })],
    );

    expect(view.lines[0].quantity).toBe(4);
    expect(view.lines[0].availability).toBe('insufficient');
    expect(view.lines[0].available).toBe(2);
    expect(view.checkoutReady).toBe(false);
  });

  it('flags a sold out line as insufficient with nothing available', () => {
    const view = priceCart(
      stored([
        { sku: 'AM-1', quantity: 2, addedPriceUah: 4599000, addedAt: 'x' },
      ]),
      [priced({ available: 0 })],
    );

    expect(view.lines[0].quantity).toBe(2);
    expect(view.lines[0].availability).toBe('insufficient');
    expect(view.lines[0].available).toBe(0);
    expect(view.issues).toEqual([{ sku: 'AM-1', kind: 'insufficient-stock' }]);
    expect(view.checkoutReady).toBe(false);
  });

  it('treats a made-to-order line as buyable at any quantity', () => {
    const view = priceCart(
      stored([
        { sku: 'AM-1', quantity: 4, addedPriceUah: 4599000, addedAt: 'x' },
      ]),
      [priced({ available: 0, isMadeToOrder: true, madeToOrderDays: 14 })],
    );

    expect(view.lines[0].availability).toBe('made-to-order');
    expect(view.checkoutReady).toBe(true);
  });

  it('reports zero available for a made-to-order line even when the catalog carries stock', () => {
    const view = priceCart(
      stored([
        { sku: 'AM-1', quantity: 4, addedPriceUah: 4599000, addedAt: 'x' },
      ]),
      [priced({ available: 3, isMadeToOrder: true, madeToOrderDays: 14 })],
    );

    expect(view.lines[0].availability).toBe('made-to-order');
    expect(view.lines[0].available).toBe(0);
    expect(view.checkoutReady).toBe(true);
  });

  it('keeps the stored order of lines', () => {
    const view = priceCart(
      stored([
        { sku: 'AM-2', quantity: 1, addedPriceUah: 100000, addedAt: 'x' },
        { sku: 'AM-1', quantity: 1, addedPriceUah: 4599000, addedAt: 'x' },
      ]),
      [priced(), priced({ sku: 'AM-2', priceUah: 100000 })],
    );

    expect(view.lines.map((line) => line.sku)).toEqual(['AM-2', 'AM-1']);
  });
});
