import { z } from 'zod';
import { lexicalDocSchema } from './lexical';
import { localizedStringSchema, localizedTextSchema } from './localized-string';

export const skuSchema = z
  .string()
  .trim()
  .min(4)
  .max(32)
  .regex(/^[A-Z0-9-]+$/, 'sku must be uppercase letters, digits and dashes');

export const slugSchema = z
  .string()
  .trim()
  .min(3)
  .max(96)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'slug must be lowercase words joined by dashes');

export const productTypeSchema = z.enum([
  'ring',
  'earrings',
  'necklace',
  'pendant',
  'bracelet',
  'chain',
  'other',
]);
export const metalSchema = z.enum(['gold', 'silver']);
export const metalColorSchema = z.enum(['white', 'yellow', 'red']);
export const finenessSchema = z.enum(['585', '750', '925']);
export const coatingSchema = z.enum(['rhodium', 'gold-plated', 'none']);
export const genderSchema = z.enum(['women', 'men', 'unisex']);
export const stoneKindSchema = z.enum([
  'diamond',
  'sapphire',
  'emerald',
  'ruby',
  'topaz',
  'amethyst',
  'opal',
  'pearl',
  'zirconia',
  'enamel',
  'ceramic',
  'none',
]);
export const stoneOriginSchema = z.enum(['natural', 'lab-grown', 'synthetic']);
export const productTagSchema = z.enum([
  'new',
  'bestseller',
  'outlet',
  'price-of-week',
  'engravable',
  'certificate',
]);
export const productStatusSchema = z.enum(['draft', 'published', 'archived']);

const kopiykySchema = z.number().int().positive();

export const stoneInputSchema = z.object({
  kind: stoneKindSchema,
  color: z.string().trim().max(40).optional(),
  caratTotal: z.number().positive().optional(),
  count: z.number().int().positive().optional(),
  cut: z.string().trim().max(40).optional(),
  origin: stoneOriginSchema.optional(),
  certificate: z
    .object({
      lab: z.enum(['GIA', 'IGI', 'other']),
      number: z.string().trim().min(3).max(40),
      assetId: z.string().uuid().optional(),
    })
    .optional(),
});

export const variantInputSchema = z
  .object({
    sku: skuSchema,
    metalColor: metalColorSchema,
    size: z.string().trim().max(12).optional(),
    caratTotal: z.number().positive().optional(),
    priceUah: kopiykySchema,
    compareAtPriceUah: kopiykySchema.optional(),
    weightGrams: z.number().positive().optional(),
    order: z.number().int().min(0).optional(),
  })
  .refine(
    (v) => v.compareAtPriceUah === undefined || v.compareAtPriceUah > v.priceUah,
    { message: 'compareAtPriceUah must be above priceUah, it is the old price', path: ['compareAtPriceUah'] },
  );

export const productImageInputSchema = z.object({
  assetId: z.string().uuid(),
  alt: localizedStringSchema,
  focal: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional(),
  order: z.number().int().min(0),
});

export const engravingInputSchema = z.object({
  enabled: z.boolean(),
  maxChars: z.number().int().positive().max(60),
  fonts: z.array(z.string().trim().min(1)).min(1),
  priceUah: z.number().int().min(0),
  previewAnchor: z
    .object({ x: z.number(), y: z.number(), rotation: z.number() })
    .optional(),
});

export const seoInputSchema = z.object({
  title: localizedTextSchema.optional(),
  description: localizedTextSchema.optional(),
  ogAssetId: z.string().uuid().optional(),
});

const optionalFromApi = <T extends z.ZodTypeAny>(schema: T) =>
  schema
    .nullish()
    .transform((value) => (value === null ? undefined : value))
    .optional();

const productBaseShape = {
  slug: slugSchema,
  name: localizedStringSchema,
  description: optionalFromApi(z.object({ uk: lexicalDocSchema, en: lexicalDocSchema })),
  aboutCollection: optionalFromApi(z.object({ uk: lexicalDocSchema, en: lexicalDocSchema })),
  careNotes: optionalFromApi(z.object({ uk: lexicalDocSchema, en: lexicalDocSchema })),

  type: productTypeSchema,
  subtype: optionalFromApi(z.string().trim().max(40)),
  collectionId: optionalFromApi(z.string().uuid()),
  gender: optionalFromApi(genderSchema),

  metal: metalSchema,
  metalColors: z.array(metalColorSchema).min(1),
  fineness: finenessSchema,
  coating: optionalFromApi(coatingSchema),
  hasAssayMark: z.boolean().default(true),

  stones: z.array(stoneInputSchema).default([]),

  averageWeightGrams: z.number().positive(),
  dimensionsMm: optionalFromApi(
    z.object({
      length: z.number().positive(),
      width: z.number().positive(),
      height: z.number().positive(),
    }),
  ),
  shippingWeightGrams: z.number().positive(),

  images: z.array(productImageInputSchema).default([]),
  engraving: optionalFromApi(engravingInputSchema),
  madeToOrderDays: optionalFromApi(z.number().int().positive().max(120)),

  variants: z.array(variantInputSchema).default([]),
  tags: z.array(productTagSchema).default([]),
  seo: optionalFromApi(seoInputSchema),
  relatedProductIds: z.array(z.string().uuid()).default([]),
};

const uniqueSkus = (variants: { sku: string }[], ctx: z.RefinementCtx) => {
  const seen = new Set<string>();

  variants.forEach((variant, index) => {
    if (seen.has(variant.sku)) {
      ctx.addIssue({
        code: 'custom',
        message: `duplicate sku ${variant.sku}`,
        path: ['variants', index, 'sku'],
      });
    }
    seen.add(variant.sku);
  });
};

const variantColorsExist = (
  value: { metalColors: string[]; variants: { metalColor: string }[] },
  ctx: z.RefinementCtx,
) => {
  value.variants.forEach((variant, index) => {
    if (!value.metalColors.includes(variant.metalColor)) {
      ctx.addIssue({
        code: 'custom',
        message: `variant colour ${variant.metalColor} is not in metalColors`,
        path: ['variants', index, 'metalColor'],
      });
    }
  });
};

export const productDraftInputSchema = z.object(productBaseShape).superRefine((value, ctx) => {
  uniqueSkus(value.variants, ctx);
  variantColorsExist(value, ctx);
});

export const publishProductInputSchema = productDraftInputSchema.superRefine((value, ctx) => {
  if (value.variants.length === 0) {
    ctx.addIssue({ code: 'custom', message: 'a published product needs at least one variant', path: ['variants'] });
  }

  if (value.images.length === 0) {
    ctx.addIssue({ code: 'custom', message: 'a published product needs at least one image', path: ['images'] });
  }
});

export type ProductDraftInput = z.infer<typeof productDraftInputSchema>;
export type PublishProductInput = z.infer<typeof publishProductInputSchema>;
export type VariantInput = z.infer<typeof variantInputSchema>;
export type StoneInput = z.infer<typeof stoneInputSchema>;
export type ProductImageInput = z.infer<typeof productImageInputSchema>;
export type ProductStatus = z.infer<typeof productStatusSchema>;
export type ProductType = z.infer<typeof productTypeSchema>;
export type Metal = z.infer<typeof metalSchema>;
export type MetalColor = z.infer<typeof metalColorSchema>;
export type Fineness = z.infer<typeof finenessSchema>;
export type StoneKind = z.infer<typeof stoneKindSchema>;

export interface ProductListItem {
  id: string;
  slug: string;
  name: { uk: string; en: string };
  type: ProductType;
  subtype?: string;
  metal: Metal;
  metalColors: MetalColor[];
  fineness: Fineness;
  stoneKinds: StoneKind[];
  stoneColors: string[];
  sizes: string[];
  collection?: { slug: string; name: { uk: string; en: string } };
  fromPriceUah: number;
  compareAtFromPriceUah?: number;
  tags: string[];
  card: { assetId: string; key: string; lqip?: string; alt: { uk: string; en: string } } | null;
  defaultSku: string;
}

export interface PublishedProduct extends ProductDraftInput {
  id: string;
  status: 'published';
  publishedAt: string;
  updatedAt: string;
}
