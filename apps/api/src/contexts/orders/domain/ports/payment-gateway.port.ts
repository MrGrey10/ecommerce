import type { PaymentHandoff } from '@art-mento/shared-types';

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

export interface PaymentGateway {
  readonly provider: string;
  checkout(order: PaymentCheckout): PaymentHandoff;
  verify(body: { data?: unknown; signature?: unknown }): VerifiedPayment;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');
