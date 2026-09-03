import type { FacetKey } from './facets';

type Translate = ((key: string, values?: Record<string, string | number>) => string) & {
  has?: (key: string) => boolean;
};

const translated = (t: Translate, key: string, fallback: string): string =>
  t.has && !t.has(key) ? fallback : t(key);

const METAL_KEY: Record<string, string> = {
  gold: 'spec.metalGold',
  silver: 'spec.metalSilver',
};

const COLOR_KEY: Record<string, string> = {
  white: 'spec.colorWhite',
  yellow: 'spec.colorYellow',
  red: 'spec.colorRed',
};

const TAG_KEY: Record<string, string> = {
  new: 'badge.new',
  bestseller: 'badge.bestseller',
  outlet: 'badge.outlet',
  'price-of-week': 'badge.priceOfWeek',
  engravable: 'badge.engravable',
  certificate: 'badge.certificate',
};

export const facetValueLabel = (
  key: FacetKey,
  value: string,
  t: Translate,
  collectionNames: Record<string, string> = {},
): string => {
  switch (key) {
    case 'type':
      return translated(t, `menu.type.${value}`, value);
    case 'metal':
      return METAL_KEY[value] ? t(METAL_KEY[value]) : value;
    case 'color':
      return COLOR_KEY[value] ? t(COLOR_KEY[value]) : value;
    case 'stone':
      return translated(t, `stone.${value}`, value);
    case 'stoneColor':
      return translated(t, `stoneColor.${value}`, value);
    case 'tag':
      return TAG_KEY[value] ? t(TAG_KEY[value]) : value;
    case 'price':
      return translated(t, `facet.price.${value}`, value);
    case 'collection':
      return collectionNames[value] ?? value;
    default:
      return value;
  }
};

export const facetGroupLabel = (key: FacetKey, t: Translate): string => t(`facet.group.${key}`);
