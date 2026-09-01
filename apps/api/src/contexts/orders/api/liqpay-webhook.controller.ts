import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ConfirmPaymentHandler } from '../application/commands/confirm-payment.handler';

@Controller('webhooks')
export class LiqPayWebhookController {
  constructor(private readonly confirm: ConfirmPaymentHandler) {}

  @Post('liqpay')
  @HttpCode(200)
  async receive(
    @Body() body: { data?: unknown; signature?: unknown },
  ): Promise<{ received: true }> {
    await this.confirm.execute(body);

    return { received: true };
  }
}
