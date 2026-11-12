import { z } from "zod";
import type { PaymentHandoff } from "./payment";

export const ORDER_HOLD_CAP_MINUTES = 60;

export const PAYMENT_METHODS = ["liqpay", "stripe"] as const;

export const paymentMethodSchema = z.enum(PAYMENT_METHODS);

export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

export const startPaymentInputSchema = z.object({
  method: paymentMethodSchema,
  locale: z.enum(["uk", "en"]),
});

export type StartPaymentInput = z.infer<typeof startPaymentInputSchema>;

export type PaymentStart =
  | { method: "liqpay"; handoff: PaymentHandoff }
  | { method: "stripe"; url: string };
