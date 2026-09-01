import { Inject, Injectable } from '@nestjs/common';
import type { PaymentHandoff } from '@art-mento/shared-types';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../../domain/ports/payment-gateway.port';
import type { OrderReadModel } from './get-order-by-token.query';

@Injectable()
export class PaymentOffer {
  constructor(
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}

  for(read: OrderReadModel, now: Date = new Date()): PaymentHandoff | null {
    if (
      read.view.status !== 'pending' ||
      read.reservedUntil.getTime() <= now.getTime()
    ) {
      return null;
    }

    return this.gateway.checkout({
      orderId: read.id,
      orderNumber: read.view.orderNumber,
      totalUah: read.view.totalUah,
      confirmationToken: read.confirmationToken,
    });
  }
}
