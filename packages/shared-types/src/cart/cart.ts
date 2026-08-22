import { z } from 'zod';
import { skuSchema } from '../content/product';
import type { LocalizedString } from '../index';

export const CART_MAX_QUANTITY = 10;
export const CART_MAX_LINES = 20;

export const cartQuantitySchema = z
  .number()
  .int()
  .min(1)
  .max(CART_MAX_QUANTITY);

export const cartSessionIdSchema = z.uuid();

export const cartLineInputSchema = z.object({
  sku: skuSchema,
  quantity: cartQuantitySchema,
});

export type CartLineInput = z.infer<typeof cartLineInputSchema>;

export type CartAvailability =
  | 'in-stock'
  | 'made-to-order'
  | 'insufficient'
  | 'unavailable';

export interface CartLineView {
  sku: string;
  slug: string;
  name: LocalizedString;
  image: { key: string; lqip?: string | null; alt: LocalizedString } | null;
  metalColor: 'white' | 'yellow' | 'red';
  size?: string | null;
  quantity: number;
  unitPriceUah: number;
  lineTotalUah: number;
  addedPriceUah: number;
  priceChanged: boolean;
  availability: CartAvailability;
  available: number;
}

export interface CartIssue {
  sku: string;
  kind: 'price-changed' | 'insufficient-stock' | 'unavailable';
}

export interface CartView {
  lines: CartLineView[];
  itemCount: number;
  subtotalUah: number;
  currency: 'UAH';
  issues: CartIssue[];
  checkoutReady: boolean;
  updatedAt: string;
}
