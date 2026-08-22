import { Module } from '@nestjs/common';
import type Redis from 'ioredis';
import { CatalogModule } from '../catalog/catalog.module';
import { REDIS } from '../../system/redis/redis.module';
import { CartController } from './api/cart.controller';
import { CartService } from './cart.service';
import { CART_STORE } from './domain/ports/cart-store.port';
import { RedisCartStore } from './infrastructure/redis-cart.store';
import { CartPublicApi } from './public-api';

@Module({
  imports: [CatalogModule],
  controllers: [CartController],
  providers: [
    CartService,
    CartPublicApi,
    {
      provide: CART_STORE,
      inject: [REDIS],
      useFactory: (redis: Redis) => new RedisCartStore(redis),
    },
  ],
  exports: [CartPublicApi],
})
export class CartModule {}
