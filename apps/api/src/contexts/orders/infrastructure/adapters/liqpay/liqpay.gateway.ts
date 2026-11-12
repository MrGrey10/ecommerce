import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  LIQPAY_CHECKOUT_URL,
  type PaymentStart,
} from '@art-mento/shared-types';
import { ValidationFailedError } from '../../../../../system/errors/validation-failed.error';
import type {
  PaymentCheckout,
  PaymentRail,
  VerifiedPayment,
} from '../../../domain/ports/payment-rail.port';
import { toHryvnia, toKopiyky } from './hryvnia';
import {
  decodePayload,
  encodePayload,
  matchesSignature,
  signPayload,
} from './liqpay-signature';

const PAID_STATUSES = new Set(['success', 'sandbox']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RECORDED_FIELDS = [
  'payment_id',
  'status',
  'amount',
  'currency',
  'order_id',
  'liqpay_order_id',
  'err_code',
] as const;

interface LiqPayCallback {
  payment_id?: number | string;
  status?: string;
  order_id?: string;
  amount?: number | string;
  currency?: string;
  liqpay_order_id?: string;
  err_code?: string;
}

const refuse = (path: string, message: string): never => {
  throw new ValidationFailedError([{ path, message }]);
};

@Injectable()
export class LiqPayRail implements PaymentRail {
  readonly method = 'liqpay';
  readonly holdMinutes = 0;

  constructor(private readonly config: ConfigService) {}

  start(order: PaymentCheckout): Promise<PaymentStart> {
    const sandbox = this.config.get<string>('LIQPAY_SANDBOX') === 'true';
    const data = encodePayload({
      version: 3,
      public_key: this.config.getOrThrow<string>('LIQPAY_PUBLIC_KEY'),
      action: 'pay',
      amount: toHryvnia(order.totalUah),
      currency: 'UAH',
      description: `Art Mento ${order.orderNumber}`,
      order_id: order.orderId,
      result_url: `${this.config.getOrThrow<string>('WEB_URL')}/uk/order/${
        order.confirmationToken
      }?from=liqpay`,
      server_url: `${this.config.getOrThrow<string>(
        'API_PUBLIC_URL',
      )}/api/webhooks/liqpay`,
      ...(sandbox ? { sandbox: '1' } : {}),
    });

    return Promise.resolve({
      method: 'liqpay',
      handoff: {
        provider: 'liqpay',
        url: LIQPAY_CHECKOUT_URL,
        data,
        signature: signPayload(
          this.config.getOrThrow<string>('LIQPAY_PRIVATE_KEY'),
          data,
        ),
      },
    });
  }

  release(): Promise<void> {
    return Promise.resolve();
  }

  verify(body: { data?: unknown; signature?: unknown }): VerifiedPayment {
    const data = typeof body.data === 'string' ? body.data : '';
    const signature = typeof body.signature === 'string' ? body.signature : '';

    if (data === '' || signature === '') {
      refuse('data', 'a liqpay callback carries data and signature');
    }

    const expected = signPayload(
      this.config.getOrThrow<string>('LIQPAY_PRIVATE_KEY'),
      data,
    );

    if (!matchesSignature(expected, signature)) {
      refuse('signature', 'the callback signature does not match the payload');
    }

    let callback: LiqPayCallback;

    try {
      callback = decodePayload(data) as LiqPayCallback;
    } catch {
      return refuse('data', 'the callback payload is not base64 json');
    }

    const orderId = String(callback.order_id ?? '');
    const reference = String(callback.payment_id ?? '');
    const providerStatus = String(callback.status ?? '');

    if (!UUID.test(orderId)) {
      refuse('order_id', 'the callback names no order of ours');
    }

    if (reference === '' || providerStatus === '') {
      refuse('payment_id', 'the callback carries no payment id or status');
    }

    return {
      eventId: `${reference}:${providerStatus}`,
      orderId,
      reference,
      paid: PAID_STATUSES.has(providerStatus),
      providerStatus,
      amountUah: toKopiyky(callback.amount ?? 0),
      currency: String(callback.currency ?? ''),
      payload: whitelistPayload(callback),
    };
  }
}

function whitelistPayload(callback: LiqPayCallback): Record<string, unknown> {
  const payload: Record<string, unknown> = {};

  for (const field of RECORDED_FIELDS) {
    if (callback[field] !== undefined) {
      payload[field] = callback[field];
    }
  }

  return payload;
}
