import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import type { PaymentStart, StartPaymentInput } from '@art-mento/shared-types';
import { OrderNotFoundError } from '../../domain/errors/order-not-found.error';
import { PaymentMethodUnavailableError } from '../../domain/errors/payment-method-unavailable.error';
import {
  PAYMENT_RAILS,
  type PaymentRail,
} from '../../domain/ports/payment-rail.port';
import {
  ORDER_REPOSITORIES,
  type OrderRepositoryFactory,
} from '../../domain/repositories/order.repository';
import { GetOrderByTokenQuery } from '../queries/get-order-by-token.query';
import { PaymentOffer } from '../queries/payment-offer';

@Injectable()
export class StartPaymentHandler {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ORDER_REPOSITORIES)
    private readonly repositories: OrderRepositoryFactory<EntityManager>,
    @Inject(PAYMENT_RAILS) private readonly rails: PaymentRail[],
    private readonly byToken: GetOrderByTokenQuery,
    private readonly offer: PaymentOffer,
  ) {}

  async execute(
    token: string,
    input: StartPaymentInput,
    now: Date = new Date(),
  ): Promise<PaymentStart> {
    const read = await this.byToken.execute(token);

    if (!read) {
      throw new OrderNotFoundError(token);
    }

    const rail = this.rails.find(
      (candidate) => candidate.method === input.method,
    );

    if (!rail || !this.offer.methods(read, now).includes(input.method)) {
      throw new PaymentMethodUnavailableError(input.method);
    }

    const reservedUntil = await this.dataSource.transaction(async (manager) => {
      const repository = this.repositories.forScope(manager);
      const order = await repository.findById(read.id);

      if (!order) {
        throw new OrderNotFoundError(token);
      }

      const locked = order.toProps();

      if (
        locked.status !== 'pending' ||
        locked.reservedUntil.getTime() <= now.getTime()
      ) {
        throw new PaymentMethodUnavailableError(input.method);
      }

      if (rail.holdMinutes === 0) {
        return order.toProps().reservedUntil;
      }

      const until = order.extendHold(
        new Date(now.getTime() + rail.holdMinutes * 60_000),
      );
      await repository.save(order);

      return until;
    });

    await Promise.all(
      this.rails.map((candidate) => candidate.release(read.id)),
    );

    return rail.start(
      {
        orderId: read.id,
        orderNumber: read.view.orderNumber,
        totalUah: read.view.totalUah,
        confirmationToken: read.confirmationToken,
      },
      reservedUntil,
      input.locale,
    );
  }
}
