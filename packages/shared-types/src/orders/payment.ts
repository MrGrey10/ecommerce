import { z } from 'zod';

export const LIQPAY_CHECKOUT_URL = 'https://www.liqpay.ua/api/3/checkout';

export const paymentHandoffSchema = z.object({
  provider: z.literal('liqpay'),
  url: z.literal(LIQPAY_CHECKOUT_URL),
  data: z.string().min(1),
  signature: z.string().min(1),
});

export type PaymentHandoff = z.infer<typeof paymentHandoffSchema>;
