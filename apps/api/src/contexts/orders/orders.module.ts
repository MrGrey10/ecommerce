import { Module } from '@nestjs/common';
import { CartModule } from '../cart/cart.module';
import { CatalogModule } from '../catalog/catalog.module';
import { OrdersController } from './api/orders.controller';
import { PlaceOrderHandler } from './application/commands/place-order.handler';
import { ReleaseExpiredReservationsJob } from './application/jobs/release-expired-reservations.job';
import { GetOrderByTokenQuery } from './application/queries/get-order-by-token.query';
import { ORDER_REPOSITORIES } from './domain/repositories/order.repository';
import { TypeOrmOrderRepositoryFactory } from './infrastructure/db/order.repository';
import { OrdersPublicApi } from './public-api';

@Module({
  imports: [CartModule, CatalogModule],
  controllers: [OrdersController],
  providers: [
    PlaceOrderHandler,
    GetOrderByTokenQuery,
    ReleaseExpiredReservationsJob,
    OrdersPublicApi,
    { provide: ORDER_REPOSITORIES, useClass: TypeOrmOrderRepositoryFactory },
  ],
  exports: [OrdersPublicApi],
})
export class OrdersModule {}
