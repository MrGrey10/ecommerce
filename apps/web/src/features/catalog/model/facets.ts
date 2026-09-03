import type { ProductListItem } from '@art-mento/shared-types';

export type FacetKey =
  | 'type'
  | 'metal'
  | 'fineness'
  | 'color'
  | 'stone'
  | 'stoneColor'
  | 'size'
  | 'collection'
  | 'tag'
  | 'price';

export type SortOrder = 'price-asc' | 'price-desc';

export interface FacetValue {
  value: string;
  count: number;
}

export interface FacetGroup {
  key: FacetKey;
  values: FacetValue[];
}

export type Filters = Partial<Record<FacetKey, string[]>>;

export interface PriceBand {
  id: string;
  fromUah: number;
  toUah?: number;
}

export const PRICE_BANDS: PriceBand[] = [
  { id: '0-1000000', fromUah: 0, toUah: 1000000 },
  { id: '1000000-3000000', fromUah: 1000000, toUah: 3000000 },
  { id: '3000000-10000000', fromUah: 3000000, toUah: 10000000 },
  { id: '10000000', fromUah: 10000000 },
];

export const FACET_KEYS: FacetKey[] = [
  'type',
  'metal',
  'fineness',
  'color',
  'stone',
  'stoneColor',
  'size',
  'collection',
  'tag',
  'price',
];

const valuesOf = (product: ProductListItem, key: FacetKey): string[] => {
  switch (key) {
    case 'type':
      return [product.type];
    case 'metal':
      return [product.metal];
    case 'fineness':
      return [product.fineness];
    case 'color':
      return product.metalColors;
    case 'stone':
      return product.stoneKinds;
    case 'stoneColor':
      return product.stoneColors;
    case 'size':
      return product.sizes;
    case 'collection':
      return product.collection ? [product.collection.slug] : [];
    case 'tag':
      return product.tags;
    case 'price':
      return PRICE_BANDS.filter(
        (band) =>
          product.fromPriceUah >= band.fromUah &&
          (band.toUah === undefined || product.fromPriceUah < band.toUah),
      ).map((band) => band.id);
  }
};

const matches = (product: ProductListItem, key: FacetKey, chosen: string[]): boolean =>
  chosen.some((value) => valuesOf(product, key).includes(value));

export const parseFilters = (params: URLSearchParams): Filters =>
  FACET_KEYS.reduce<Filters>((filters, key) => {
    const values = (params.get(key) ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);

    return values.length > 0 ? { ...filters, [key]: values } : filters;
  }, {});

export const applyFilters = (
  products: ProductListItem[],
  filters: Filters,
  except?: FacetKey,
): ProductListItem[] =>
  products.filter((product) =>
    FACET_KEYS.filter((key) => key !== except).every((key) => {
      const chosen = filters[key];

      return !chosen || chosen.length === 0 || matches(product, key, chosen);
    }),
  );

export const buildFacets = (products: ProductListItem[], filters: Filters): FacetGroup[] =>
  FACET_KEYS.map((key) => {
    const candidates = applyFilters(products, filters, key);
    const counts = new Map<string, number>();

    for (const product of candidates) {
      for (const value of valuesOf(product, key)) {
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
    }

    return {
      key,
      values: [...counts.entries()]
        .map(([value, count]) => ({ value, count }))
        .sort((left, right) => left.value.localeCompare(right.value)),
    };
  });

export const countFor = (group: FacetGroup | undefined, value: string): number =>
  group?.values.find((entry) => entry.value === value)?.count ?? 0;

export const sortProducts = (
  products: ProductListItem[],
  order: SortOrder | undefined,
): ProductListItem[] => {
  if (!order) {
    return products;
  }

  const direction = order === 'price-asc' ? 1 : -1;

  return [...products].sort(
    (left, right) => (left.fromPriceUah - right.fromPriceUah) * direction,
  );
};

export const toggleFilter = (filters: Filters, key: FacetKey, value: string): Filters => {
  const chosen = filters[key] ?? [];
  const next = chosen.includes(value)
    ? chosen.filter((entry) => entry !== value)
    : [...chosen, value];

  const { [key]: _dropped, ...rest } = filters;

  return next.length > 0 ? { ...rest, [key]: next } : rest;
};

export const toQuery = (filters: Filters, sort?: SortOrder): string => {
  const params = new URLSearchParams();

  for (const key of FACET_KEYS) {
    const chosen = filters[key];

    if (chosen && chosen.length > 0) {
      params.set(key, chosen.join(','));
    }
  }

  if (sort) {
    params.set('sort', sort);
  }

  return params.toString();
};
