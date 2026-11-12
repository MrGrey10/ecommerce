import type { PaymentMethod, PaymentStart } from '@art-mento/shared-types';

export interface PaymentCheckout {
  orderId: string;
  orderNumber: string;
  totalUah: number;
  confirmationToken: string;
}

export interface VerifiedPayment {
  eventId: string;
  orderId: string;
  reference: string;
  paid: boolean;
  providerStatus: string;
  amountUah: number;
  currency: string;
  payload: Record<string, unknown>;
}

export interface PaymentRail {
  readonly method: PaymentMethod;
  readonly holdMinutes: number;
  start(
    order: PaymentCheckout,
    holdUntil: Date,
    locale: 'uk' | 'en',
  ): Promise<PaymentStart>;
  release(orderId: string): Promise<void>;
}

export const PAYMENT_RAILS = Symbol('PAYMENT_RAILS');
