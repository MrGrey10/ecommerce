import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import { InventoryPublicApi } from '../../../inventory/public-api';
import { OutboxService } from '../../../../system/outbox/outbox.service';
import { InvalidTransitionError } from '../../domain/errors/invalid-transition.error';
import { OrderNotFoundError } from '../../domain/errors/order-not-found.error';
import { PaymentMismatchError } from '../../domain/errors/payment-mismatch.error';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../../domain/ports/payment-gateway.port';
import {
  ORDER_REPOSITORIES,
  type OrderRepositoryFactory,
} from '../../domain/repositories/order.repository';
import { PaymentInbox } from '../../infrastructure/db/payment-inbox';

@Injectable()
export class ConfirmPaymentHandler {
  private readonly logger = new Logger(ConfirmPaymentHandler.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ORDER_REPOSITORIES)
    private readonly repositories: OrderRepositoryFactory<EntityManager>,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}

  async execute(body: { data?: unknown; signature?: unknown }): Promise<void> {
    const payment = this.gateway.verify(body);

    await this.dataSource.transaction(async (manager) => {
      const repository = this.repositories.forScope(manager);
      const order = await repository.findById(payment.orderId);

      if (!order) {
        throw new OrderNotFoundError(payment.orderId);
      }

      const props = order.toProps();

      const fresh = await new PaymentInbox(manager).record({
        provider: this.gateway.provider,
        eventId: payment.eventId,
        orderId: payment.orderId,
        status: payment.providerStatus,
        amountUah: payment.amountUah,
        payload: payment.payload,
      });

      if (!fresh) {
        return;
      }

      if (!payment.paid) {
        if (props.status === 'paid') {
          this.logger.error(
            `liqpay reported ${payment.providerStatus} for ${props.orderNumber}, which is already paid; refunds are out of scope, an operator has to resolve it`,
          );
        } else {
          this.logger.warn(
            `liqpay reported ${payment.providerStatus} for ${props.orderNumber}, which stays ${props.status}`,
          );
        }

        return;
      }

      if (payment.currency !== 'UAH' || payment.amountUah !== props.totalUah) {
        throw new PaymentMismatchError(
          props.orderNumber,
          props.totalUah,
          payment.amountUah,
          payment.currency,
        );
      }

      try {
        order.pay(payment.reference, this.gateway.provider);
      } catch (error) {
        if (error instanceof InvalidTransitionError) {
          this.logger.error(
            `a payment arrived for ${props.orderNumber}, which is ${props.status}; an operator has to resolve it`,
          );
        }

        throw error;
      }

      await new InventoryPublicApi(manager).commit(order.id);
      await repository.save(order);
      await new OutboxService(manager).add(order.pullEvents());
    });
  }
}
