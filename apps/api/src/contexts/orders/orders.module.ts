import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PaymentMethod } from '@art-mento/shared-types';
import { CartModule } from '../cart/cart.module';
import { CatalogModule } from '../catalog/catalog.module';
import { LiqPayWebhookController } from './api/liqpay-webhook.controller';
import { OrdersController } from './api/orders.controller';
import { SettlePaymentHandler } from './application/commands/settle-payment.handler';
import { StartPaymentHandler } from './application/commands/start-payment.handler';
import { PlaceOrderHandler } from './application/commands/place-order.handler';
import { ReleaseExpiredReservationsJob } from './application/jobs/release-expired-reservations.job';
import { GetOrderByTokenQuery } from './application/queries/get-order-by-token.query';
import { PaymentOffer } from './application/queries/payment-offer';
import { PAYMENT_RAILS } from './domain/ports/payment-rail.port';
import { ORDER_REPOSITORIES } from './domain/repositories/order.repository';
import { TypeOrmOrderRepositoryFactory } from './infrastructure/db/order.repository';
import { LiqPayRail } from './infrastructure/adapters/liqpay/liqpay.gateway';
import { OrdersPublicApi } from './public-api';

@Module({
  imports: [CartModule, CatalogModule],
  controllers: [OrdersController, LiqPayWebhookController],
  providers: [
    PlaceOrderHandler,
    SettlePaymentHandler,
    StartPaymentHandler,
    GetOrderByTokenQuery,
    PaymentOffer,
    ReleaseExpiredReservationsJob,
    OrdersPublicApi,
    { provide: ORDER_REPOSITORIES, useClass: TypeOrmOrderRepositoryFactory },
    LiqPayRail,
    {
      provide: PAYMENT_RAILS,
      inject: [ConfigService, LiqPayRail],
      useFactory: (config: ConfigService, liqpay: LiqPayRail) => {
        const enabled = config.getOrThrow<PaymentMethod[]>('PAYMENT_METHODS');

        return [liqpay].filter((rail) => enabled.includes(rail.method));
      },
    },
  ],
  exports: [OrdersPublicApi],
})
export class OrdersModule {}
