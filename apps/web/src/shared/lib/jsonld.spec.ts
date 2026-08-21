import { describe, expect, it } from 'vitest';
import type { ProductDetail, ProductVariant } from '@/shared/api/content.types';
import { breadcrumbJsonLd, jsonLdScript, productJsonLd } from './jsonld';

const variant: ProductVariant = {
  sku: 'AM-RING-W-16',
  metalColor: 'white',
  size: '16',
  priceUah: 1234500,
  weightGrams: null,
  caratTotal: null,
  compareAtPriceUah: null,
} as ProductVariant;

const product = {
  slug: 'diamond-times-ring',
  metal: 'gold',
  fineness: '585',
  averageWeightGrams: 2.4,
  madeToOrderDays: null,
  images: [],
  variants: [variant],
} as unknown as ProductDetail;

describe('jsonLdScript', () => {
  it('escapes a script terminator inside a product name', () => {
    const payload = jsonLdScript(
      productJsonLd({
        product,
        variant,
        locale: 'uk',
        name: '</script><script>alert(1)</script>',
        url: '/uk/product/diamond-times-ring/AM-RING-W-16',
      }),
    );

    expect(payload).not.toContain('</script>');
    expect(payload).toContain('\\u003c/script\\u003e');
  });

  it('escapes a script terminator inside a breadcrumb label', () => {
    const payload = jsonLdScript(
      breadcrumbJsonLd({
        locale: 'uk',
        shopUrl: '/uk/shop',
        productUrl: '/uk/product/diamond-times-ring/AM-RING-W-16',
        shopLabel: '</script>',
        name: '</script>',
      }),
    );

    expect(payload).not.toContain('</script>');
  });

  it('escapes ampersands and line separators', () => {
    const payload = jsonLdScript({ name: 'gold & silver\u2028\u2029' });

    expect(payload).not.toContain('&');
    expect(payload).toContain('\\u0026');
    expect(payload).toContain('\\u2028');
    expect(payload).toContain('\\u2029');
  });

  it('stays parseable after escaping', () => {
    const payload = jsonLdScript({ name: '</script> & <b>' });

    expect(JSON.parse(payload)).toEqual({ name: '</script> & <b>' });
  });
});
