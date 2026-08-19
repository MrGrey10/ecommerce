import {
  emptyLexicalDoc,
  type ProductDraftInput,
} from '@art-mento/shared-types';
import { Product } from './product.aggregate';
import { ContentPublishedEvent } from '../events/content-published.event';
import { EmptyVariantListError } from '../errors/empty-variant-list.error';
import { DuplicateSkuError } from '../errors/duplicate-sku.error';
import { InvalidContentError } from '../errors/invalid-content.error';

const variant = (
  over: Partial<ProductDraftInput['variants'][number]> = {},
) => ({
  sku: 'AM-RING-585-17',
  metalColor: 'white' as const,
  size: '17',
  priceUah: 4599000,
  ...over,
});

const input = (over: Partial<ProductDraftInput> = {}): ProductDraftInput =>
  ({
    slug: 'diamond-times-ring',
    name: { uk: 'Каблучка The Diamond Times', en: 'The Diamond Times Ring' },
    type: 'ring',
    metal: 'gold',
    fineness: '585',
    metalColors: ['white'],
    hasAssayMark: true,
    averageWeightGrams: 2.4,
    shippingWeightGrams: 60,
    stones: [],
    images: [
      {
        assetId: '3f1c1b6e-0f6f-4c2e-9a1a-1a2b3c4d5e6f',
        alt: { uk: 'Каблучка', en: 'Ring' },
        order: 0,
      },
    ],
    variants: [variant()],
    tags: [],
    relatedProductIds: [],
    ...over,
  }) as ProductDraftInput;

describe('Product.draft', () => {
  it('starts as a draft', () => {
    const product = Product.draft(input());

    expect(product.status).toBe('draft');
    expect(product.publishedAt).toBeUndefined();
  });

  it('raises no event, because a draft is not visible to anyone', () => {
    expect(Product.draft(input()).pullEvents()).toHaveLength(0);
  });

  it('rejects invalid content up front', () => {
    expect(() => Product.draft(input({ slug: 'Not A Slug' }))).toThrow(
      InvalidContentError,
    );
  });

  it('accepts a draft with no variants and no images, because a draft is work in progress', () => {
    const product = Product.draft(input({ variants: [], images: [] }));

    expect(product.status).toBe('draft');
  });

  it('rejects a duplicate sku', () => {
    expect(() =>
      Product.draft(input({ variants: [variant(), variant({ size: '18' })] })),
    ).toThrow(DuplicateSkuError);
  });
});

describe('Product.publish', () => {
  it('goes live and stamps publishedAt', () => {
    const product = Product.draft(input());

    product.publish();

    expect(product.status).toBe('published');
    expect(product.publishedAt).toBeInstanceOf(Date);
  });

  it('raises exactly one event carrying the slug and every sku', () => {
    const product = Product.draft(
      input({
        metalColors: ['white', 'yellow'],
        variants: [
          variant(),
          variant({ sku: 'AM-RING-585-18', metalColor: 'yellow', size: '18' }),
        ],
      }),
    );

    product.publish();
    const events = product.pullEvents();

    expect(events).toHaveLength(1);
    expect(events[0]).toBeInstanceOf(ContentPublishedEvent);
    expect((events[0] as ContentPublishedEvent).payload).toEqual({
      productId: product.id,
      slug: 'diamond-times-ring',
      skus: ['AM-RING-585-17', 'AM-RING-585-18'],
    });
  });

  it('refuses to publish without a variant, because a published product must be buyable', () => {
    const product = Product.draft(input({ variants: [] }));

    expect(() => product.publish()).toThrow(EmptyVariantListError);
    expect(product.status).toBe('draft');
  });

  it('refuses to publish without an image', () => {
    const product = Product.draft(input({ images: [] }));

    expect(() => product.publish()).toThrow(InvalidContentError);
  });

  it('refuses invalid rich text', () => {
    const badDescription = {
      uk: {
        root: {
          type: 'root',
          version: 1,
          children: [{ type: 'iframe', version: 1 }],
        },
      },
      en: emptyLexicalDoc,
    } as unknown as ProductDraftInput['description'];

    expect(() => Product.draft(input({ description: badDescription }))).toThrow(
      InvalidContentError,
    );
  });

  it('raises no second event when nothing changed since the last publish', () => {
    const product = Product.draft(input());
    product.publish();
    product.pullEvents();

    product.publish();

    expect(product.pullEvents()).toHaveLength(0);
  });

  it('raises an event again after a real change', () => {
    const product = Product.draft(input());
    product.publish();
    product.pullEvents();

    product.update(input({ name: { uk: 'Каблучка Times', en: 'Times Ring' } }));
    product.publish();

    expect(product.pullEvents()).toHaveLength(1);
  });
});

describe('Product.update', () => {
  it('keeps a published product published', () => {
    const product = Product.draft(input());
    product.publish();

    product.update(input({ tags: ['new'] }));

    expect(product.status).toBe('published');
    expect(product.tags).toEqual(['new']);
  });

  it('produces a snapshot the repository stores as a revision', () => {
    const product = Product.draft(input());

    product.update(input({ tags: ['bestseller'] }));

    expect(product.snapshot()).toMatchObject({
      slug: 'diamond-times-ring',
      tags: ['bestseller'],
    });
  });

  it('rejects a change that breaks an invariant', () => {
    const product = Product.draft(input());

    expect(() => product.update(input({ metalColors: [] }))).toThrow(
      InvalidContentError,
    );
    expect(product.metalColors).toEqual(['white']);
  });
});

describe('Product.archive', () => {
  it('takes a published product out of the storefront', () => {
    const product = Product.draft(input());
    product.publish();

    product.archive();

    expect(product.status).toBe('archived');
  });

  it('refuses to publish an archived product without a deliberate restore', () => {
    const product = Product.draft(input());
    product.archive();

    expect(() => product.publish()).toThrow(InvalidContentError);
  });
});

describe('Product.restore', () => {
  it('rebuilds an aggregate from stored state without raising events', () => {
    const product = Product.restore({
      id: '9c3f1b6e-0f6f-4c2e-9a1a-1a2b3c4d5e6f',
      status: 'published',
      publishedAt: new Date('2026-08-01T10:00:00Z'),
      props: input(),
    });

    expect(product.status).toBe('published');
    expect(product.pullEvents()).toHaveLength(0);
  });
});
