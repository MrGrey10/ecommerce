import type { ProductListItem } from '@art-mento/shared-types';
import { describe, expect, it } from 'vitest';
import {
  PRICE_BANDS,
  applyFilters,
  buildFacets,
  countFor,
  parseFilters,
  sortProducts,
  toQuery,
  toggleFilter,
} from './facets';

const product = (over: Partial<ProductListItem>): ProductListItem => ({
  id: over.slug ?? 'id',
  slug: 'item',
  name: { uk: 'Прикраса', en: 'Piece' },
  type: 'ring',
  metal: 'gold',
  metalColors: ['white'],
  fineness: '585',
  stoneKinds: [],
  stoneColors: [],
  sizes: [],
  tags: [],
  fromPriceUah: 1000000,
  card: null,
  defaultSku: 'SKU',
  ...over,
});

const CATALOG: ProductListItem[] = [
  product({
    slug: 'gold-diamond',
    metal: 'gold',
    fineness: '585',
    metalColors: ['white'],
    stoneKinds: ['diamond'],
    sizes: ['16', '17'],
    fromPriceUah: 5000000,
    tags: ['new'],
  }),
  product({
    slug: 'gold-sapphire',
    metal: 'gold',
    fineness: '750',
    metalColors: ['yellow'],
    stoneKinds: ['sapphire'],
    sizes: ['17'],
    fromPriceUah: 12000000,
  }),
  product({
    slug: 'silver-plain',
    type: 'chain',
    metal: 'silver',
    fineness: '925',
    metalColors: ['white'],
    stoneKinds: [],
    sizes: [],
    fromPriceUah: 150000,
    tags: ['outlet'],
  }),
];

const group = (key: string, products = CATALOG, filters = {}) =>
  buildFacets(products, filters).find((facet) => facet.key === key);

describe('parseFilters', () => {
  it('reads one value per group', () => {
    expect(parseFilters(new URLSearchParams('metal=gold'))).toEqual({ metal: ['gold'] });
  });

  it('reads several values in one group', () => {
    expect(parseFilters(new URLSearchParams('metal=gold,silver'))).toEqual({
      metal: ['gold', 'silver'],
    });
  });

  it('ignores query keys that are not facets', () => {
    expect(parseFilters(new URLSearchParams('sort=price-asc&page=2'))).toEqual({});
  });

  it('drops empty values rather than filtering on nothing', () => {
    expect(parseFilters(new URLSearchParams('metal=&stone=diamond'))).toEqual({
      stone: ['diamond'],
    });
  });
});

describe('applyFilters', () => {
  it('returns everything when nothing is chosen', () => {
    expect(applyFilters(CATALOG, {})).toHaveLength(3);
  });

  it('treats values inside one group as or', () => {
    const kept = applyFilters(CATALOG, { fineness: ['585', '925'] });

    expect(kept.map((item) => item.slug)).toEqual(['gold-diamond', 'silver-plain']);
  });

  it('treats separate groups as and', () => {
    const kept = applyFilters(CATALOG, { metal: ['gold'], fineness: ['750'] });

    expect(kept.map((item) => item.slug)).toEqual(['gold-sapphire']);
  });

  it('matches a product when any of its own values matches', () => {
    const kept = applyFilters(CATALOG, { size: ['16'] });

    expect(kept.map((item) => item.slug)).toEqual(['gold-diamond']);
  });

  it('filters by price band', () => {
    const kept = applyFilters(CATALOG, { price: ['0-1000000'] });

    expect(kept.map((item) => item.slug)).toEqual(['silver-plain']);
  });

  it('returns nothing when the combination excludes everything', () => {
    expect(applyFilters(CATALOG, { metal: ['silver'], stone: ['diamond'] })).toEqual([]);
  });
});

describe('buildFacets', () => {
  it('counts how many products each value would leave', () => {
    expect(countFor(group('metal'), 'gold')).toBe(2);
    expect(countFor(group('metal'), 'silver')).toBe(1);
  });

  it('hides a value that would return nothing', () => {
    const stones = group('stone', CATALOG, { metal: ['silver'] });

    expect(stones?.values).toEqual([]);
  });

  it('counts a group against the other groups, not against itself', () => {
    const metals = group('metal', CATALOG, { metal: ['gold'] });

    expect(countFor(metals, 'silver')).toBe(1);
  });

  it('narrows other groups by the active filter', () => {
    const fineness = group('fineness', CATALOG, { metal: ['gold'] });

    expect(fineness?.values.map((value) => value.value)).toEqual(['585', '750']);
  });

  it('offers a price band only when something sits in it', () => {
    const prices = group('price');
    const offered = prices?.values.map((value) => value.value) ?? [];

    expect(offered.length).toBeGreaterThan(0);
    expect(offered.every((band) => PRICE_BANDS.some((known) => known.id === band))).toBe(true);
  });
});

describe('sortProducts', () => {
  it('keeps catalogue order by default', () => {
    expect(sortProducts(CATALOG, undefined).map((item) => item.slug)).toEqual([
      'gold-diamond',
      'gold-sapphire',
      'silver-plain',
    ]);
  });

  it('sorts by price up', () => {
    expect(sortProducts(CATALOG, 'price-asc').map((item) => item.slug)).toEqual([
      'silver-plain',
      'gold-diamond',
      'gold-sapphire',
    ]);
  });

  it('sorts by price down', () => {
    expect(sortProducts(CATALOG, 'price-desc')[0].slug).toBe('gold-sapphire');
  });

  it('leaves the given list untouched', () => {
    const before = CATALOG.map((item) => item.slug);
    sortProducts(CATALOG, 'price-desc');

    expect(CATALOG.map((item) => item.slug)).toEqual(before);
  });
});

describe('toggleFilter', () => {
  it('adds a value that was not chosen', () => {
    expect(toggleFilter({}, 'metal', 'gold')).toEqual({ metal: ['gold'] });
  });

  it('removes a value that was chosen', () => {
    expect(toggleFilter({ metal: ['gold'] }, 'metal', 'gold')).toEqual({});
  });

  it('keeps the rest of the group', () => {
    expect(toggleFilter({ metal: ['gold', 'silver'] }, 'metal', 'gold')).toEqual({
      metal: ['silver'],
    });
  });
});

describe('toQuery', () => {
  it('writes groups as comma separated values', () => {
    expect(toQuery({ metal: ['gold', 'silver'] })).toBe('metal=gold%2Csilver');
  });

  it('keeps the sort order alongside the filters', () => {
    expect(toQuery({ metal: ['gold'] }, 'price-asc')).toBe('metal=gold&sort=price-asc');
  });

  it('writes nothing for an empty selection', () => {
    expect(toQuery({})).toBe('');
  });
});
