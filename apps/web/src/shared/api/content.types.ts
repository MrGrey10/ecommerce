import type { LexicalDoc, LocalizedString, ProductListItem } from '@art-mento/shared-types';

export type { ProductListItem };

export interface ProductImage {
  assetId: string;
  key: string;
  alt: LocalizedString;
  focal?: { x: number; y: number } | null;
  order: number;
  lqip?: string | null;
  width?: number | null;
  height?: number | null;
}

export interface ProductVariant {
  sku: string;
  metalColor: 'white' | 'yellow' | 'red';
  size?: string | null;
  caratTotal?: number | null;
  priceUah: number;
  compareAtPriceUah?: number | null;
  weightGrams?: number | null;
  order: number;
}

export interface ProductStone {
  kind: string;
  color?: string | null;
  caratTotal?: number | null;
  count?: number | null;
  cut?: string | null;
  origin?: string | null;
  certificate?: { lab: string; number: string } | null;
}

export interface ProductDetail {
  id: string;
  slug: string;
  status: 'draft' | 'published' | 'archived';
  name: LocalizedString;
  description?: { uk: LexicalDoc; en: LexicalDoc } | null;
  aboutCollection?: { uk: LexicalDoc; en: LexicalDoc } | null;
  careNotes?: { uk: LexicalDoc; en: LexicalDoc } | null;
  type: string;
  subtype?: string | null;
  gender?: string | null;
  metal: 'gold' | 'silver';
  metalColors: ('white' | 'yellow' | 'red')[];
  fineness: '585' | '750' | '925';
  coating?: string | null;
  hasAssayMark: boolean;
  averageWeightGrams: number;
  dimensionsMm?: { length: number; width: number; height: number } | null;
  shippingWeightGrams: number;
  engraving?: { enabled: boolean; maxChars: number; fonts: string[]; priceUah: number } | null;
  madeToOrderDays?: number | null;
  tags: string[];
  seo?: {
    title?: LocalizedString;
    description?: LocalizedString;
  } | null;
  publishedAt?: string | null;
  updatedAt: string;
  variants: ProductVariant[];
  images: ProductImage[];
  stones: ProductStone[];
}

export interface Availability {
  sku: string;
  available: number;
  priceUah: number;
  isMadeToOrder: boolean;
}
