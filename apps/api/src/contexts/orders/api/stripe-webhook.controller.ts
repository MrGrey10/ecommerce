import {
  Controller,
  Headers,
  HttpCode,
  Post,
  Req,
  type RawBodyRequest,
} from '@nestjs/common';
import type { Request } from 'express';
import { ValidationFailedError } from '../../../system/errors/validation-failed.error';
import { SettlePaymentHandler } from '../application/commands/settle-payment.handler';
import { StripeRail } from '../infrastructure/adapters/stripe/stripe.rail';

@Controller('webhooks')
export class StripeWebhookController {
  constructor(
    private readonly rail: StripeRail,
    private readonly settle: SettlePaymentHandler,
  ) {}

  @Post('stripe')
  @HttpCode(200)
  async receive(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string | undefined,
  ): Promise<{ received: true }> {
    if (!req.rawBody || !signature) {
      throw new ValidationFailedError([
        {
          path: 'stripe-signature',
          message: 'a stripe webhook carries a raw body and a signature',
        },
      ]);
    }

    const payment = this.rail.verify(req.rawBody, signature);

    if (payment) {
      await this.settle.execute(this.rail.method, payment);
    }

    return { received: true };
  }
}
