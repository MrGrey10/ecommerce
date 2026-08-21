import { describe, expect, it } from 'vitest';
import { buildVariantGrid, suggestSku } from './variant-grid';
import type { MetalColor } from '@art-mento/shared-types';

const existing = [
  { sku: 'AM-RING-585-W17', metalColor: 'white' as const, size: '17', priceUah: 4599000, order: 0 },
];

describe('suggestSku', () => {
  it('builds an uppercase sku from the parts', () => {
    expect(suggestSku('am-ring', 'white', '17.5')).toBe('AM-RING-W175');
  });

  it('drops a missing size', () => {
    expect(suggestSku('am-ring', 'yellow', undefined)).toBe('AM-RING-Y');
  });

  it('strips characters a sku cannot carry', () => {
    expect(suggestSku('am ring/585', 'red', '18')).toBe('AMRING585-R18');
  });
});

describe('buildVariantGrid', () => {
  it('makes one row per colour and size', () => {
    const rows = buildVariantGrid({
      skuPrefix: 'am-ring',
      colors: ['white', 'yellow'],
      sizes: ['16', '17'],
      existing: [],
      basePriceUah: 4599000,
    });

    expect(rows).toHaveLength(4);
    expect(rows.map((row) => row.sku)).toEqual([
      'AM-RING-W16',
      'AM-RING-W17',
      'AM-RING-Y16',
      'AM-RING-Y17',
    ]);
  });

  it('keeps the price and sku an editor already set for a row that still exists', () => {
    const rows = buildVariantGrid({
      skuPrefix: 'am-ring',
      colors: ['white'],
      sizes: ['17', '18'],
      existing: [{ ...existing[0], priceUah: 5000000 }],
      basePriceUah: 4599000,
    });

    expect(rows[0]).toMatchObject({ sku: 'AM-RING-585-W17', priceUah: 5000000 });
    expect(rows[1]).toMatchObject({ sku: 'AM-RING-W18', priceUah: 4599000 });
  });

  it('drops rows for a colour the product no longer comes in', () => {
    const rows = buildVariantGrid({
      skuPrefix: 'am-ring',
      colors: ['yellow'],
      sizes: ['17'],
      existing,
      basePriceUah: 4599000,
    });

    expect(rows).toHaveLength(1);
    expect(rows[0].metalColor).toBe('yellow');
  });

  it('numbers rows in a stable order', () => {
    const rows = buildVariantGrid({
      skuPrefix: 'am-ring',
      colors: ['white', 'yellow'],
      sizes: ['16', '17'],
      existing: [],
      basePriceUah: 1000,
    });

    expect(rows.map((row) => row.order)).toEqual([0, 1, 2, 3]);
  });

  it('handles a product with no sizes at all', () => {
    const rows = buildVariantGrid({
      skuPrefix: 'am-pendant',
      colors: ['white'],
      sizes: [],
      existing: [],
      basePriceUah: 189000,
    });

    expect(rows).toHaveLength(1);
    expect(rows[0].size).toBeUndefined();
    expect(rows[0].sku).toBe('AM-PENDANT-W');
  });

  it('fills the whole grid at the largest shape the form offers', () => {
    const colors: MetalColor[] = ['white', 'yellow', 'red'];
    const sizes = ['15', '15.5', '16', '16.5', '17', '17.5', '18', '18.5', '19', '19.5', '20'];

    const rows = buildVariantGrid({
      skuPrefix: 'am-ring',
      colors,
      sizes,
      existing: [],
      basePriceUah: 4599000,
    });

    expect(rows).toHaveLength(colors.length * sizes.length);
    expect(new Set(rows.map((row) => row.sku)).size).toBe(rows.length);
    expect(rows.map((row) => row.order)).toEqual(rows.map((_, index) => index));
  });

  it('preserves every edit when the grid is rebuilt at that size', () => {
    const colors: MetalColor[] = ['white', 'yellow', 'red'];
    const sizes = ['15', '15.5', '16', '16.5', '17', '17.5', '18', '18.5', '19', '19.5', '20'];
    const first = buildVariantGrid({
      skuPrefix: 'am-ring',
      colors,
      sizes,
      existing: [],
      basePriceUah: 4599000,
    });

    const edited = first.map((row, index) =>
      index % 4 === 0
        ? { ...row, priceUah: row.priceUah + index * 1000, weightGrams: 2.5 }
        : row,
    );

    const rebuilt = buildVariantGrid({
      skuPrefix: 'am-ring',
      colors,
      sizes,
      existing: edited,
      basePriceUah: 4599000,
    });

    expect(rebuilt).toHaveLength(edited.length);
    expect(rebuilt.map((row) => [row.sku, row.priceUah, row.weightGrams])).toEqual(
      edited.map((row) => [row.sku, row.priceUah, row.weightGrams]),
    );
  });

  it('keeps the edits that survive when a colour is dropped from that grid', () => {
    const sizes = ['15', '15.5', '16', '16.5', '17', '17.5', '18', '18.5', '19', '19.5', '20'];
    const full = buildVariantGrid({
      skuPrefix: 'am-ring',
      colors: ['white', 'yellow', 'red'],
      sizes,
      existing: [],
      basePriceUah: 4599000,
    }).map((row) => ({ ...row, priceUah: 5000000 }));

    const narrowed = buildVariantGrid({
      skuPrefix: 'am-ring',
      colors: ['white', 'red'],
      sizes,
      existing: full,
      basePriceUah: 4599000,
    });

    expect(narrowed).toHaveLength(2 * sizes.length);
    expect(narrowed.every((row) => row.priceUah === 5000000)).toBe(true);
    expect(narrowed.some((row) => row.metalColor === 'yellow')).toBe(false);
  });

  it('never repeats a sku, even when two rows would suggest the same one', () => {
    const rows = buildVariantGrid({
      skuPrefix: 'am',
      colors: ['white'],
      sizes: ['17', '17'],
      existing: [],
      basePriceUah: 1000,
    });

    expect(new Set(rows.map((row) => row.sku)).size).toBe(rows.length);
  });
});
