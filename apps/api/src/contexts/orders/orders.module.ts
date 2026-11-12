import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PaymentMethod } from '@art-mento/shared-types';
import { AuthModule } from '../../system/auth/auth.module';
import { CartModule } from '../cart/cart.module';
import { CatalogModule } from '../catalog/catalog.module';
import { AdminPaymentsController } from './api/admin-payments.controller';
import { LiqPayWebhookController } from './api/liqpay-webhook.controller';
import { OrdersController } from './api/orders.controller';
import { StripeWebhookController } from './api/stripe-webhook.controller';
import { SettlePaymentHandler } from './application/commands/settle-payment.handler';
import { StartPaymentHandler } from './application/commands/start-payment.handler';
import { PlaceOrderHandler } from './application/commands/place-order.handler';
import { ReleaseExpiredReservationsJob } from './application/jobs/release-expired-reservations.job';
import { GetOrderByTokenQuery } from './application/queries/get-order-by-token.query';
import { PaymentExceptionsQuery } from './application/queries/payment-exceptions.query';
import { PaymentOffer } from './application/queries/payment-offer';
import { PAYMENT_RAILS } from './domain/ports/payment-rail.port';
import { ORDER_REPOSITORIES } from './domain/repositories/order.repository';
import { TypeOrmOrderRepositoryFactory } from './infrastructure/db/order.repository';
import { LiqPayRail } from './infrastructure/adapters/liqpay/liqpay.gateway';
import {
  STRIPE_CLIENT,
  createStripeClient,
} from './infrastructure/adapters/stripe/stripe-client';
import { StripeRail } from './infrastructure/adapters/stripe/stripe.rail';
import { OrdersPublicApi } from './public-api';

@Module({
  imports: [AuthModule, CartModule, CatalogModule],
  controllers: [
    OrdersController,
    LiqPayWebhookController,
    StripeWebhookController,
    AdminPaymentsController,
  ],
  providers: [
    PlaceOrderHandler,
    SettlePaymentHandler,
    StartPaymentHandler,
    GetOrderByTokenQuery,
    PaymentOffer,
    PaymentExceptionsQuery,
    ReleaseExpiredReservationsJob,
    OrdersPublicApi,
    { provide: ORDER_REPOSITORIES, useClass: TypeOrmOrderRepositoryFactory },
    LiqPayRail,
    StripeRail,
    {
      provide: STRIPE_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        createStripeClient(config.get<string>('STRIPE_SECRET_KEY')),
    },
    {
      provide: PAYMENT_RAILS,
      inject: [ConfigService, LiqPayRail, StripeRail],
      useFactory: (
        config: ConfigService,
        liqpay: LiqPayRail,
        stripe: StripeRail,
      ) => {
        const enabled = config.getOrThrow<PaymentMethod[]>('PAYMENT_METHODS');

        return [liqpay, stripe].filter((rail) => enabled.includes(rail.method));
      },
    },
  ],
  exports: [OrdersPublicApi],
})
export class OrdersModule {}
