import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { SettlePaymentHandler } from '../application/commands/settle-payment.handler';
import { LiqPayRail } from '../infrastructure/adapters/liqpay/liqpay.gateway';

@Controller('webhooks')
export class LiqPayWebhookController {
  constructor(
    private readonly rail: LiqPayRail,
    private readonly settle: SettlePaymentHandler,
  ) {}

  @Post('liqpay')
  @HttpCode(200)
  async receive(
    @Body() body: { data?: unknown; signature?: unknown },
  ): Promise<{ received: true }> {
    const payment = this.rail.verify(body);
    await this.settle.execute(this.rail.method, payment);

    return { received: true };
  }
}
