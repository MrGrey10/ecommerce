import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import { InventoryPublicApi } from '../../../inventory/public-api';
import { OutboxService } from '../../../../system/outbox/outbox.service';
import {
  PAYMENT_RAILS,
  type PaymentRail,
  type VerifiedPayment,
} from '../../domain/ports/payment-rail.port';
import {
  ORDER_REPOSITORIES,
  type OrderRepositoryFactory,
} from '../../domain/repositories/order.repository';
import { PaymentExceptions } from '../../infrastructure/db/payment-exceptions';
import { PaymentInbox } from '../../infrastructure/db/payment-inbox';

export type SettleOutcome = 'paid' | 'duplicate' | 'not_paid' | 'exception';

@Injectable()
export class SettlePaymentHandler {
  private readonly logger = new Logger(SettlePaymentHandler.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ORDER_REPOSITORIES)
    private readonly repositories: OrderRepositoryFactory<EntityManager>,
    @Inject(PAYMENT_RAILS) private readonly rails: PaymentRail[],
  ) {}

  async execute(
    provider: string,
    payment: VerifiedPayment,
  ): Promise<SettleOutcome> {
    const outcome = await this.dataSource.transaction(async (manager) => {
      const repository = this.repositories.forScope(manager);
      const order = await repository.findById(payment.orderId);

      if (!order) {
        if (!payment.paid) {
          this.logger.warn(
            `${provider} reported ${payment.providerStatus} for unknown order ${payment.orderId}`,
          );

          return 'not_paid';
        }

        this.logger.error(
          `a ${provider} payment arrived for unknown order ${payment.orderId}; an operator has to resolve it`,
        );
        await new PaymentExceptions(manager).record({
          provider,
          eventId: payment.eventId,
          orderId: null,
          reference: payment.reference,
          amountUah: payment.amountUah,
          currency: payment.currency,
          reason: 'order_unknown',
          payload: { ...payment.payload, orderId: payment.orderId },
        });

        return 'exception';
      }

      const props = order.toProps();

      const fresh = await new PaymentInbox(manager).record({
        provider,
        eventId: payment.eventId,
        orderId: payment.orderId,
        status: payment.providerStatus,
        amountUah: payment.amountUah,
        payload: payment.payload,
      });

      if (!fresh) {
        return 'duplicate';
      }

      if (!payment.paid) {
        if (props.status === 'paid') {
          this.logger.error(
            `${provider} reported ${payment.providerStatus} for ${props.orderNumber}, which is already paid; refunds are out of scope, an operator has to resolve it`,
          );
        } else {
          this.logger.warn(
            `${provider} reported ${payment.providerStatus} for ${props.orderNumber}, which stays ${props.status}`,
          );
        }

        return 'not_paid';
      }

      const exception = async (
        reason: 'order_not_pending' | 'amount_mismatch',
      ): Promise<SettleOutcome> => {
        await new PaymentExceptions(manager).record({
          provider,
          eventId: payment.eventId,
          orderId: payment.orderId,
          reference: payment.reference,
          amountUah: payment.amountUah,
          currency: payment.currency,
          reason,
          payload: payment.payload,
        });

        return 'exception';
      };

      if (props.status !== 'pending') {
        this.logger.error(
          `a ${provider} payment arrived for ${props.orderNumber}, which is ${props.status}; an operator has to resolve it`,
        );

        return exception('order_not_pending');
      }

      if (payment.currency !== 'UAH' || payment.amountUah !== props.totalUah) {
        this.logger.error(
          `a ${provider} payment of ${payment.amountUah} ${payment.currency} does not match ${props.orderNumber}, which totals ${props.totalUah} UAH; an operator has to resolve it`,
        );

        return exception('amount_mismatch');
      }

      order.pay(payment.reference, provider);
      await new InventoryPublicApi(manager).commit(order.id);
      await repository.save(order);
      await new OutboxService(manager).add(order.pullEvents());

      return 'paid';
    });

    if (outcome === 'paid') {
      await this.releaseRails(payment.orderId);
    }

    return outcome;
  }

  private async releaseRails(orderId: string): Promise<void> {
    const results = await Promise.allSettled(
      this.rails.map((rail) => rail.release(orderId)),
    );

    for (const result of results) {
      if (result.status === 'rejected') {
        this.logger.error(
          `could not release a payment rail for ${orderId}: ${String(result.reason)}`,
        );
      }
    }
  }
}
