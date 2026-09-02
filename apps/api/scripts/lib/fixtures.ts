import type { LexicalDoc, MetalColor, ProductDraftInput } from '@art-mento/shared-types';
import type { Rgb } from './png';

export const doc = (uk: string, en: string): { uk: LexicalDoc; en: LexicalDoc } => ({
  uk: paragraph(uk),
  en: paragraph(en),
});

const paragraph = (text: string): LexicalDoc => ({
  root: {
    type: 'root',
    version: 1,
    children: [
      {
        type: 'paragraph',
        version: 1,
        children: [{ type: 'text', version: 1, text, format: 0 }],
      },
    ],
  },
});

export const RING_SIZES = ['15', '15.5', '16', '16.5', '17', '17.5', '18', '18.5'];

interface VariantGridInput {
  skuPrefix: string;
  colors: MetalColor[];
  sizes: string[];
  basePriceUah: number;
  pricePerHalfSizeUah?: number;
  compareAtPriceUah?: number;
}

export const variantGrid = ({
  skuPrefix,
  colors,
  sizes,
  basePriceUah,
  pricePerHalfSizeUah = 0,
  compareAtPriceUah,
}: VariantGridInput): ProductDraftInput['variants'] =>
  colors.flatMap((color, colorIndex) =>
    sizes.map((size, sizeIndex) => ({
      sku: `${skuPrefix}-${color.slice(0, 1)}${size.replace('.', '')}`.toUpperCase(),
      metalColor: color,
      size,
      priceUah: basePriceUah + sizeIndex * pricePerHalfSizeUah,
      compareAtPriceUah: compareAtPriceUah
        ? compareAtPriceUah + sizeIndex * pricePerHalfSizeUah
        : undefined,
      order: colorIndex * sizes.length + sizeIndex,
    })),
  );

export interface SeedProduct {
  product: Omit<ProductDraftInput, 'images'>;
  image: {
    photoKey: string;
    alsoPhotoKeys?: string[];
    palette: [Rgb, Rgb];
    alt: { uk: string; en: string };
  };
}

const GOLD: Rgb = { r: 212, g: 175, b: 55 };
const DEEP_GOLD: Rgb = { r: 120, g: 92, b: 24 };
const WHITE_GOLD: Rgb = { r: 226, g: 228, b: 232 };
const SLATE: Rgb = { r: 96, g: 104, b: 118 };
const SILVER: Rgb = { r: 198, g: 202, b: 209 };
const GRAPHITE: Rgb = { r: 70, g: 74, b: 82 };

export const seedProducts: SeedProduct[] = [
  {
    product: {
      slug: 'diamond-times-ring',
      name: { uk: 'Каблучка The Diamond Times', en: 'The Diamond Times Ring' },
      description: doc(
        'Каблучка з білого золота 585 проби з трьома діамантами огранки «принцеса».',
        'White gold 585 ring with three princess-cut diamonds.',
      ),
      careNotes: doc('Знімайте перед контактом з водою.', 'Remove before contact with water.'),
      type: 'ring',
      subtype: 'engagement',
      gender: 'women',
      metal: 'gold',
      metalColors: ['white'],
      fineness: '585',
      coating: 'rhodium',
      hasAssayMark: true,
      stones: [
        {
          kind: 'diamond',
          color: 'colourless',
          caratTotal: 0.36,
          count: 3,
          cut: 'princess',
          origin: 'natural',
          certificate: { lab: 'GIA', number: '2141438171' },
        },
      ],
      averageWeightGrams: 2.35,
      dimensionsMm: { length: 18, width: 18, height: 5.5 },
      shippingWeightGrams: 55,
      variants: variantGrid({
        skuPrefix: 'AM-DTR-585',
        colors: ['white'],
        sizes: RING_SIZES,
        basePriceUah: 5299000,
        pricePerHalfSizeUah: 12000,
      }),
      tags: ['new', 'certificate'],
      seo: {
        title: { uk: 'Каблучка The Diamond Times — біле золото 585', en: 'The Diamond Times Ring — white gold 585' },
        description: {
          uk: 'Каблучка з білого золота 585 проби з діамантами GIA.',
          en: 'White gold 585 ring with GIA certified diamonds.',
        },
      },
      relatedProductIds: [],
    },
    image: {
      photoKey: 'ring-solitaire',
      alsoPhotoKeys: ['ring-sapphire', 'ring-band'],
      palette: [WHITE_GOLD, SLATE],
      alt: { uk: 'Каблучка з діамантами', en: 'Diamond ring' },
    },
  },
  {
    product: {
      slug: 'eternity-band-750',
      name: { uk: 'Обручка Eternity', en: 'Eternity Band' },
      description: doc(
        'Обручка з жовтого золота 750 проби з дорожкою діамантів по колу.',
        'Yellow gold 750 band with a full circle of diamonds.',
      ),
      type: 'ring',
      subtype: 'wedding-band',
      gender: 'unisex',
      metal: 'gold',
      metalColors: ['yellow', 'white'],
      fineness: '750',
      hasAssayMark: true,
      stones: [
        { kind: 'diamond', color: 'colourless', caratTotal: 0.5, count: 18, cut: 'brilliant', origin: 'lab-grown' },
      ],
      averageWeightGrams: 3.1,
      shippingWeightGrams: 60,
      variants: variantGrid({
        skuPrefix: 'AM-ETB-750',
        colors: ['yellow', 'white'],
        sizes: ['16', '16.5', '17', '17.5', '18', '18.5'],
        basePriceUah: 8990000,
        pricePerHalfSizeUah: 25000,
        compareAtPriceUah: 9990000,
      }),
      tags: ['bestseller', 'engravable'],
      engraving: { enabled: true, maxChars: 20, fonts: ['serif', 'script'], priceUah: 45000 },
      madeToOrderDays: 14,
      relatedProductIds: [],
    },
    image: {
      photoKey: 'ring-band',
      alsoPhotoKeys: ['ring-signet'],
      palette: [GOLD, DEEP_GOLD],
      alt: { uk: 'Обручка Eternity', en: 'Eternity band' },
    },
  },
  {
    product: {
      slug: 'sapphire-drop-earrings',
      name: { uk: 'Сережки Sapphire Drop', en: 'Sapphire Drop Earrings' },
      description: doc(
        'Сережки з жовтого золота 585 проби з сапфірами грушоподібної форми.',
        'Yellow gold 585 earrings with pear-shaped sapphires.',
      ),
      type: 'earrings',
      gender: 'women',
      metal: 'gold',
      metalColors: ['yellow'],
      fineness: '585',
      hasAssayMark: true,
      stones: [
        { kind: 'sapphire', color: 'blue', caratTotal: 1.8, count: 2, cut: 'pear', origin: 'natural' },
        { kind: 'diamond', color: 'colourless', caratTotal: 0.12, count: 12, origin: 'natural' },
      ],
      averageWeightGrams: 4.2,
      shippingWeightGrams: 70,
      variants: variantGrid({
        skuPrefix: 'AM-SDE-585',
        colors: ['yellow'],
        sizes: ['one'],
        basePriceUah: 7450000,
      }),
      tags: ['new'],
      relatedProductIds: [],
    },
    image: {
      photoKey: 'earrings-sapphire',
      alsoPhotoKeys: ['necklace-gold'],
      palette: [GOLD, SLATE],
      alt: { uk: 'Сережки з сапфірами', en: 'Sapphire earrings' },
    },
  },
  {
    product: {
      slug: 'signet-ring-750',
      name: { uk: 'Каблучка-печатка Monogram', en: 'Monogram Signet Ring' },
      description: doc(
        'Чоловіча каблучка-печатка з червоного золота 750 проби, готова до гравіювання монограми.',
        'Red gold 750 signet ring for men, ready for a monogram engraving.',
      ),
      type: 'ring',
      subtype: 'signet',
      gender: 'men',
      metal: 'gold',
      metalColors: ['red'],
      fineness: '750',
      hasAssayMark: true,
      stones: [{ kind: 'none' }],
      averageWeightGrams: 8.6,
      dimensionsMm: { length: 20, width: 20, height: 9 },
      shippingWeightGrams: 90,
      variants: variantGrid({
        skuPrefix: 'AM-SIG-750',
        colors: ['red'],
        sizes: ['18', '18.5', '19', '19.5', '20', '20.5', '21', '21.5'],
        basePriceUah: 12900000,
        pricePerHalfSizeUah: 60000,
      }),
      tags: ['engravable'],
      engraving: {
        enabled: true,
        maxChars: 3,
        fonts: ['serif'],
        priceUah: 90000,
        previewAnchor: { x: 0.5, y: 0.42, rotation: 0 },
      },
      madeToOrderDays: 21,
      relatedProductIds: [],
    },
    image: {
      photoKey: 'ring-signet',
      alsoPhotoKeys: ['ring-solitaire'],
      palette: [{ r: 196, g: 128, b: 96 }, DEEP_GOLD],
      alt: { uk: 'Каблучка-печатка', en: 'Signet ring' },
    },
  },
  {
    product: {
      slug: 'silver-chain-necklace',
      name: { uk: 'Ланцюжок Silver Rope', en: 'Silver Rope Chain' },
      description: doc(
        'Ланцюжок зі срібла 925 проби, плетіння «джгут», з родієвим покриттям.',
        'Sterling silver 925 rope chain with rhodium coating.',
      ),
      type: 'chain',
      gender: 'unisex',
      metal: 'silver',
      metalColors: ['white'],
      fineness: '925',
      coating: 'rhodium',
      hasAssayMark: true,
      stones: [],
      averageWeightGrams: 12.4,
      shippingWeightGrams: 80,
      variants: variantGrid({
        skuPrefix: 'AM-SRC-925',
        colors: ['white'],
        sizes: ['45', '50', '55', '60'],
        basePriceUah: 289000,
        pricePerHalfSizeUah: 22000,
      }),
      tags: ['bestseller'],
      relatedProductIds: [],
    },
    image: {
      photoKey: 'chain-silver',
      alsoPhotoKeys: ['necklace-gold', 'bracelet-gold'],
      palette: [SILVER, GRAPHITE],
      alt: { uk: 'Срібний ланцюжок', en: 'Silver chain' },
    },
  },
  {
    product: {
      slug: 'silver-opal-pendant',
      name: { uk: 'Підвіска Opal Moon', en: 'Opal Moon Pendant' },
      description: doc(
        'Підвіска зі срібла 925 проби з австралійським опалом.',
        'Sterling silver 925 pendant with an Australian opal.',
      ),
      aboutCollection: doc(
        'Колекція Moon народилася з нічного неба над Карпатами.',
        'The Moon collection came from the night sky over the Carpathians.',
      ),
      type: 'pendant',
      gender: 'women',
      metal: 'silver',
      metalColors: ['white'],
      fineness: '925',
      hasAssayMark: true,
      stones: [{ kind: 'opal', color: 'white', caratTotal: 2.4, count: 1, cut: 'cabochon', origin: 'natural' }],
      averageWeightGrams: 3.8,
      shippingWeightGrams: 45,
      variants: variantGrid({
        skuPrefix: 'AM-OMP-925',
        colors: ['white'],
        sizes: ['one'],
        basePriceUah: 189000,
        compareAtPriceUah: 249000,
      }),
      tags: ['outlet', 'price-of-week'],
      relatedProductIds: [],
    },
    image: {
      photoKey: 'pendant-opal',
      alsoPhotoKeys: ['chain-silver'],
      palette: [{ r: 230, g: 228, b: 240 }, SLATE],
      alt: { uk: 'Підвіска з опалом', en: 'Opal pendant' },
    },
  },
];

export const seedCollection = {
  slug: 'moon',
  name: { uk: 'Колекція Moon', en: 'Moon Collection' },
  story: doc(
    'Срібло, опали та нічне небо над Карпатами.',
    'Silver, opals and the night sky over the Carpathians.',
  ),
  order: 1,
};
