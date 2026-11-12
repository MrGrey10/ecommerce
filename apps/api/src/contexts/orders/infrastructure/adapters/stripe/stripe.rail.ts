import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import type { PaymentStart } from '@art-mento/shared-types';
import { ValidationFailedError } from '../../../../../system/errors/validation-failed.error';
import type {
  PaymentCheckout,
  PaymentRail,
  VerifiedPayment,
} from '../../../domain/ports/payment-rail.port';
import { PaymentAttempts } from '../../db/payment-attempts';
import { STRIPE_CLIENT, type StripeClient } from './stripe-client';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class StripeRail implements PaymentRail {
  readonly method = 'stripe';
  readonly holdMinutes = 30;
  private readonly logger = new Logger(StripeRail.name);

  constructor(
    private readonly config: ConfigService,
    @Inject(STRIPE_CLIENT) private readonly client: StripeClient,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async start(
    order: PaymentCheckout,
    holdUntil: Date,
    locale: 'uk' | 'en',
  ): Promise<PaymentStart> {
    const returnUrl = `${this.config.getOrThrow<string>('WEB_URL')}/${locale}/order/${
      order.confirmationToken
    }?from=stripe`;

    const session = await this.client.checkout.sessions.create({
      mode: 'payment',
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'uah',
            unit_amount: order.totalUah,
            product_data: { name: `Art Mento ${order.orderNumber}` },
          },
        },
      ],
      client_reference_id: order.orderId,
      metadata: { orderId: order.orderId },
      payment_intent_data: { metadata: { orderId: order.orderId } },
      expires_at: Math.floor(holdUntil.getTime() / 1000),
      success_url: returnUrl,
      cancel_url: returnUrl,
    });

    await new PaymentAttempts(this.dataSource.manager).record({
      orderId: order.orderId,
      provider: this.method,
      reference: session.id,
      expiresAt: holdUntil,
    });

    return { method: 'stripe', url: session.url as string };
  }

  async release(orderId: string): Promise<void> {
    try {
      const attempts = new PaymentAttempts(this.dataSource.manager);

      for (const reference of await attempts.open(orderId, this.method)) {
        try {
          await this.client.checkout.sessions.expire(reference);
        } catch (error) {
          this.logger.warn(
            `could not expire stripe session ${reference}: ${String(error)}`,
          );
        }

        await attempts.markReleased(reference);
      }
    } catch (error) {
      this.logger.error(
        `could not release stripe sessions of ${orderId}: ${String(error)}`,
      );
    }
  }

  verify(rawBody: Buffer, signature: string): VerifiedPayment | null {
    let event;

    try {
      event = this.client.webhooks.constructEvent(
        rawBody,
        signature,
        this.config.getOrThrow<string>('STRIPE_WEBHOOK_SECRET'),
      );
    } catch {
      throw new ValidationFailedError([
        {
          path: 'stripe-signature',
          message: 'the webhook signature does not match the payload',
        },
      ]);
    }

    if (event.type !== 'checkout.session.completed') {
      return null;
    }

    const session = event.data.object;
    const orderId = session.metadata?.orderId ?? '';
    const intent = session.payment_intent;
    const reference = typeof intent === 'string' ? intent : (intent?.id ?? '');

    if (
      session.payment_status !== 'paid' ||
      !UUID.test(orderId) ||
      reference === ''
    ) {
      return null;
    }

    return {
      eventId: event.id,
      orderId,
      reference,
      paid: true,
      providerStatus: 'paid',
      amountUah: session.amount_total ?? 0,
      currency: (session.currency ?? '').toUpperCase(),
      payload: {
        session_id: session.id,
        payment_intent: reference,
        amount_total: session.amount_total,
        currency: session.currency,
        payment_status: session.payment_status,
      },
    };
  }
}
