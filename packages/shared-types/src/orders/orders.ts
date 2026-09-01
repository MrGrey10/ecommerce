import { z } from 'zod';
import { skuSchema } from '../content/product';
import type { LocalizedString } from '../index';
import type { PaymentHandoff } from './payment';

export const ORDER_RESERVATION_MINUTES = 15;

export const DELIVERY_METHODS = {
  'nova-poshta-branch': { priceUah: 8000 },
  'nova-poshta-courier': { priceUah: 12000 },
  ukrposhta: { priceUah: 5500 },
} as const;

type DeliveryMethodKey = keyof typeof DELIVERY_METHODS;

export const deliveryMethodSchema = z.enum(
  Object.keys(DELIVERY_METHODS) as [DeliveryMethodKey, ...DeliveryMethodKey[]],
);

export const orderStatusSchema = z.enum([
  'pending',
  'paid',
  'in_production',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
]);

export const ukrainianPhoneSchema = z
  .string()
  .trim()
  .regex(/^\+380\d{9}$/, 'phone must be a Ukrainian mobile number like +380671234567');

export const placeOrderInputSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerPhone: ukrainianPhoneSchema,
  customerEmail: z.email().trim().optional(),
  deliveryMethod: deliveryMethodSchema,
  deliveryAddress: z.string().trim().min(4).max(300),
  expectedTotalUah: z.number().int().nonnegative(),
  idempotencyKey: z.uuid(),
});

export type OrderStatus = z.infer<typeof orderStatusSchema>;
export type DeliveryMethod = z.infer<typeof deliveryMethodSchema>;
export type PlaceOrderInput = z.infer<typeof placeOrderInputSchema>;

export interface OrderLineView {
  sku: string;
  slug: string;
  name: LocalizedString;
  metalColor: 'white' | 'yellow' | 'red';
  size?: string | null;
  quantity: number;
  unitPriceUah: number;
  lineTotalUah: number;
}

export interface OrderView {
  orderNumber: string;
  status: OrderStatus;
  lines: OrderLineView[];
  subtotalUah: number;
  shippingUah: number;
  totalUah: number;
  currency: 'UAH';
  delivery: { method: DeliveryMethod; address: string };
  customer: { name: string; phone: string; email?: string | null };
  placedAt: string;
}

export interface PlacedOrder {
  order: OrderView;
  confirmationToken: string;
  payment: PaymentHandoff | null;
}

export interface OrderByToken {
  order: OrderView;
  payment: PaymentHandoff | null;
}

export interface PriceChangedLine {
  sku: string;
  wasUah: number;
  nowUah: number;
}

export const orderLineInputSchema = z.object({
  sku: skuSchema,
  quantity: z.number().int().min(1),
});
