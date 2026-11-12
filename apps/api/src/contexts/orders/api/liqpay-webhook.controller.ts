import { Body, Controller, HttpCode, Inject, Post } from '@nestjs/common';
import { SettlePaymentHandler } from '../application/commands/settle-payment.handler';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../domain/ports/payment-gateway.port';

@Controller('webhooks')
export class LiqPayWebhookController {
  constructor(
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
    private readonly settle: SettlePaymentHandler,
  ) {}

  @Post('liqpay')
  @HttpCode(200)
  async receive(
    @Body() body: { data?: unknown; signature?: unknown },
  ): Promise<{ received: true }> {
    const payment = this.gateway.verify(body);
    await this.settle.execute(this.gateway.provider, payment);

    return { received: true };
  }
}
