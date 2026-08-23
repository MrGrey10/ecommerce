import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { parseApiEnv } from './system/config/api-env.schema';
import { HealthModule } from './health/health.module';
import { DatabaseModule } from './database/database.module';
import { ContentModule } from './contexts/content/content.module';
import { CatalogModule } from './contexts/catalog/catalog.module';
import { CartModule } from './contexts/cart/cart.module';
import { OrdersModule } from './contexts/orders/orders.module';
import { OutboxModule } from './system/outbox/outbox.module';
import { RedisModule } from './system/redis/redis.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env'],
      validate: (raw: Record<string, unknown>) => parseApiEnv(raw),
    }),
    DatabaseModule,
    RedisModule,
    ContentModule,
    CatalogModule,
    CartModule,
    OrdersModule,
    OutboxModule,
    HealthModule,
  ],
})
export class AppModule {}
