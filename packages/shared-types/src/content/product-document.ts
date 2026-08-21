import type { LexicalDoc } from './lexical';

interface LocalizedString {
  uk: string;
  en: string;
}

export interface LocalizedDoc {
  uk: LexicalDoc;
  en: LexicalDoc;
}

export interface ProductImageView {
  assetId: string;
  key: string;
  alt: LocalizedString;
  focal?: { x: number; y: number } | null;
  order: number;
  lqip?: string | null;
  width?: number | null;
  height?: number | null;
}

export interface ProductVariantView {
  sku: string;
  metalColor: 'white' | 'yellow' | 'red';
  size?: string | null;
  caratTotal?: number | null;
  priceUah: number;
  compareAtPriceUah?: number | null;
  weightGrams?: number | null;
  order: number;
}

export interface ProductStoneView {
  kind: string;
  color?: string | null;
  caratTotal?: number | null;
  count?: number | null;
  cut?: string | null;
  origin?: string | null;
  certificate?: { lab: string; number: string } | null;
}

export interface ProductDocument {
  id: string;
  slug: string;
  status: 'draft' | 'published' | 'archived';
  name: LocalizedString;
  description?: LocalizedDoc | null;
  aboutCollection?: LocalizedDoc | null;
  careNotes?: LocalizedDoc | null;
  type: string;
  subtype?: string | null;
  collectionId?: string | null;
  gender?: string | null;
  metal: 'gold' | 'silver';
  metalColors: ('white' | 'yellow' | 'red')[];
  fineness: '585' | '750' | '925';
  coating?: string | null;
  hasAssayMark: boolean;
  averageWeightGrams: number;
  dimensionsMm?: { length: number; width: number; height: number } | null;
  shippingWeightGrams: number;
  engraving?: {
    enabled: boolean;
    maxChars: number;
    fonts: string[];
    priceUah: number;
  } | null;
  madeToOrderDays?: number | null;
  tags: string[];
  seo?: {
    title?: LocalizedString;
    description?: LocalizedString;
  } | null;
  relatedProductIds?: string[];
  publishedAt?: string | null;
  updatedAt: string;
  variants: ProductVariantView[];
  images: ProductImageView[];
  stones: ProductStoneView[];
}

export interface Availability {
  sku: string;
  available: number;
  priceUah: number;
  isMadeToOrder: boolean;
}
