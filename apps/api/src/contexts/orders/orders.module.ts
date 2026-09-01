import { Module } from '@nestjs/common';
import { CartModule } from '../cart/cart.module';
import { CatalogModule } from '../catalog/catalog.module';
import { LiqPayWebhookController } from './api/liqpay-webhook.controller';
import { OrdersController } from './api/orders.controller';
import { ConfirmPaymentHandler } from './application/commands/confirm-payment.handler';
import { PlaceOrderHandler } from './application/commands/place-order.handler';
import { ReleaseExpiredReservationsJob } from './application/jobs/release-expired-reservations.job';
import { GetOrderByTokenQuery } from './application/queries/get-order-by-token.query';
import { PaymentOffer } from './application/queries/payment-offer';
import { PAYMENT_GATEWAY } from './domain/ports/payment-gateway.port';
import { ORDER_REPOSITORIES } from './domain/repositories/order.repository';
import { TypeOrmOrderRepositoryFactory } from './infrastructure/db/order.repository';
import { LiqPayGateway } from './infrastructure/adapters/liqpay/liqpay.gateway';
import { OrdersPublicApi } from './public-api';

@Module({
  imports: [CartModule, CatalogModule],
  controllers: [OrdersController, LiqPayWebhookController],
  providers: [
    PlaceOrderHandler,
    ConfirmPaymentHandler,
    GetOrderByTokenQuery,
    PaymentOffer,
    ReleaseExpiredReservationsJob,
    OrdersPublicApi,
    { provide: ORDER_REPOSITORIES, useClass: TypeOrmOrderRepositoryFactory },
    { provide: PAYMENT_GATEWAY, useClass: LiqPayGateway },
  ],
  exports: [OrdersPublicApi],
})
export class OrdersModule {}
