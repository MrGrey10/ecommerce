import type { Locale } from '@art-mento/shared-types';
import type { ProductDetail, ProductVariant } from '@/shared/api/content.types';
import { cdnUrl } from './cdn';

const SCRIPT_UNSAFE = /[<>&\u2028\u2029]/g;

const SCRIPT_ESCAPES: Record<string, string> = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

export const jsonLdScript = (data: unknown): string =>
  JSON.stringify(data).replace(SCRIPT_UNSAFE, (character) => SCRIPT_ESCAPES[character]);

const OFFER_AVAILABILITY = {
  inStock: 'https://schema.org/InStock',
  outOfStock: 'https://schema.org/OutOfStock',
  madeToOrder: 'https://schema.org/PreOrder',
} as const;

export const productJsonLd = ({
  product,
  variant,
  locale,
  name,
  url,
}: {
  product: ProductDetail;
  variant: ProductVariant;
  locale: Locale;
  name: string;
  url: string;
}): Record<string, unknown> => ({
  '@context': 'https://schema.org',
  '@type': 'Product',
  name,
  sku: variant.sku,
  inLanguage: locale,
  url,
  image: product.images.map((image) => cdnUrl(image.key)),
  material: product.metal === 'gold' ? 'Gold' : 'Silver',
  additionalProperty: [
    { '@type': 'PropertyValue', name: 'fineness', value: product.fineness },
    { '@type': 'PropertyValue', name: 'weightGrams', value: variant.weightGrams ?? product.averageWeightGrams },
  ],
  offers: {
    '@type': 'Offer',
    url,
    priceCurrency: 'UAH',
    price: (variant.priceUah / 100).toFixed(2),
    itemCondition: 'https://schema.org/NewCondition',
    availability: product.madeToOrderDays
      ? OFFER_AVAILABILITY.madeToOrder
      : OFFER_AVAILABILITY.inStock,
  },
});

export const breadcrumbJsonLd = ({
  locale,
  shopUrl,
  productUrl,
  shopLabel,
  name,
}: {
  locale: Locale;
  shopUrl: string;
  productUrl: string;
  shopLabel: string;
  name: string;
}): Record<string, unknown> => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  inLanguage: locale,
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: shopLabel, item: shopUrl },
    { '@type': 'ListItem', position: 2, name, item: productUrl },
  ],
});
