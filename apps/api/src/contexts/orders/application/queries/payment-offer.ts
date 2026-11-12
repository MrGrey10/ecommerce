import { Inject, Injectable } from '@nestjs/common';
import {
  ORDER_HOLD_CAP_MINUTES,
  PAYMENT_METHODS,
  type PaymentMethod,
} from '@art-mento/shared-types';
import {
  PAYMENT_RAILS,
  type PaymentRail,
} from '../../domain/ports/payment-rail.port';
import type { OrderReadModel } from './get-order-by-token.query';

@Injectable()
export class PaymentOffer {
  constructor(@Inject(PAYMENT_RAILS) private readonly rails: PaymentRail[]) {}

  methods(read: OrderReadModel, now: Date = new Date()): PaymentMethod[] {
    if (
      read.view.status !== 'pending' ||
      read.reservedUntil.getTime() <= now.getTime()
    ) {
      return [];
    }

    const cap =
      new Date(read.view.placedAt).getTime() + ORDER_HOLD_CAP_MINUTES * 60_000;

    return PAYMENT_METHODS.filter((method) => {
      const rail = this.rails.find((candidate) => candidate.method === method);

      return (
        rail !== undefined &&
        (rail.holdMinutes === 0 ||
          now.getTime() + rail.holdMinutes * 60_000 <= cap)
      );
    });
  }
}
