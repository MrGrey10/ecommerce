import {
  productDraftInputSchema,
  publishProductInputSchema,
  skuSchema,
  variantInputSchema,
} from './product';

const variant = (over: Record<string, unknown> = {}) => ({
  sku: '119232720201',
  metalColor: 'white',
  size: '17',
  priceUah: 4599000,
  ...over,
});

const draft = (over: Record<string, unknown> = {}) => ({
  slug: 'diamond-times-ring',
  name: { uk: 'Каблучка The Diamond Times', en: 'The Diamond Times Ring' },
  type: 'ring',
  metal: 'gold',
  fineness: '585',
  metalColors: ['white'],
  averageWeightGrams: 2.4,
  shippingWeightGrams: 60,
  tags: ['new'],
  variants: [variant()],
  ...over,
});

describe('skuSchema', () => {
  it('accepts an артикул of digits', () => {
    expect(skuSchema.parse('119232720201')).toBe('119232720201');
  });

  it('accepts uppercase letters and dashes', () => {
    expect(skuSchema.parse('AM-RING-585-17')).toBe('AM-RING-585-17');
  });

  it('rejects lowercase, so one sku has exactly one spelling', () => {
    expect(skuSchema.safeParse('am-ring-17').success).toBe(false);
  });

  it('rejects spaces and punctuation', () => {
    expect(skuSchema.safeParse('AM RING/17').success).toBe(false);
  });
});

describe('variantInputSchema', () => {
  it('accepts a priced variant', () => {
    expect(variantInputSchema.safeParse(variant()).success).toBe(true);
  });

  it('rejects a fractional price, because money is integer kopiyky', () => {
    expect(variantInputSchema.safeParse(variant({ priceUah: 4599.9 })).success).toBe(false);
  });

  it('rejects a zero or negative price', () => {
    expect(variantInputSchema.safeParse(variant({ priceUah: 0 })).success).toBe(false);
    expect(variantInputSchema.safeParse(variant({ priceUah: -1 })).success).toBe(false);
  });

  it('rejects a compare-at price below the price', () => {
    expect(
      variantInputSchema.safeParse(variant({ priceUah: 5000, compareAtPriceUah: 4000 })).success,
    ).toBe(false);
  });

  it('rejects a metal color outside the list', () => {
    expect(variantInputSchema.safeParse(variant({ metalColor: 'rose' })).success).toBe(false);
  });
});

describe('productDraftInputSchema', () => {
  it('accepts a draft with one variant', () => {
    expect(productDraftInputSchema.safeParse(draft()).success).toBe(true);
  });

  it('accepts a draft with no variants at all, because drafts are work in progress', () => {
    expect(productDraftInputSchema.safeParse(draft({ variants: [] })).success).toBe(true);
  });

  it('rejects a duplicate sku inside one payload', () => {
    const result = productDraftInputSchema.safeParse(
      draft({ variants: [variant(), variant({ size: '18' })] }),
    );

    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain('119232720201');
  });

  it('rejects a slug that is not url safe', () => {
    expect(productDraftInputSchema.safeParse(draft({ slug: 'Каблучка Times' })).success).toBe(false);
  });

  it('rejects a fineness that does not exist on a Ukrainian tag', () => {
    expect(productDraftInputSchema.safeParse(draft({ fineness: '999' })).success).toBe(false);
  });

  it('rejects an empty metal color list', () => {
    expect(productDraftInputSchema.safeParse(draft({ metalColors: [] })).success).toBe(false);
  });

  it('rejects a variant colour that the product does not exist in', () => {
    const result = productDraftInputSchema.safeParse(
      draft({ metalColors: ['white'], variants: [variant({ metalColor: 'yellow' })] }),
    );

    expect(result.success).toBe(false);
  });

  it('accepts stones with a certificate', () => {
    const withStone = draft({
      stones: [
        {
          kind: 'diamond',
          caratTotal: 0.25,
          count: 3,
          origin: 'natural',
          certificate: { lab: 'GIA', number: '2141438171' },
        },
      ],
    });

    expect(productDraftInputSchema.safeParse(withStone).success).toBe(true);
  });

  it('rejects engraving settings without a character limit', () => {
    expect(
      productDraftInputSchema.safeParse(
        draft({ engraving: { enabled: true, fonts: ['serif'], priceUah: 30000 } }),
      ).success,
    ).toBe(false);
  });
});

describe('publishProductInputSchema', () => {
  it('requires at least one variant, because a published product must be buyable', () => {
    expect(publishProductInputSchema.safeParse(draft({ variants: [] })).success).toBe(false);
  });

  it('requires at least one image', () => {
    expect(publishProductInputSchema.safeParse(draft()).success).toBe(false);
  });

  it('accepts the nulls the api hands back, so a document round-trips', () => {
    const fromApi = draft({
      subtype: null,
      collectionId: null,
      gender: null,
      coating: null,
      aboutCollection: null,
      careNotes: null,
      description: null,
      dimensionsMm: null,
      engraving: null,
      madeToOrderDays: null,
      seo: null,
    });

    const parsed = productDraftInputSchema.safeParse(fromApi);

    expect(parsed.success).toBe(true);
  });

  it('turns those nulls into absent fields rather than storing them', () => {
    const parsed = productDraftInputSchema.parse(
      draft({ coating: null, madeToOrderDays: null }),
    );

    expect('coating' in parsed && parsed.coating !== undefined).toBe(false);
    expect(parsed.madeToOrderDays).toBeUndefined();
  });

  it('still refuses a null where a value is required', () => {
    expect(
      productDraftInputSchema.safeParse(draft({ metal: null })).success,
    ).toBe(false);
    expect(
      productDraftInputSchema.safeParse(draft({ name: null })).success,
    ).toBe(false);
  });

  it('accepts a complete publishable product', () => {
    const publishable = draft({
      description: { uk: { root: { type: 'root', version: 1, children: [] } }, en: { root: { type: 'root', version: 1, children: [] } } },
      images: [{ assetId: '3f1c1b6e-0f6f-4c2e-9a1a-1a2b3c4d5e6f', alt: { uk: 'Каблучка', en: 'Ring' }, order: 0 }],
    });

    expect(publishProductInputSchema.safeParse(publishable).success).toBe(true);
  });
});
