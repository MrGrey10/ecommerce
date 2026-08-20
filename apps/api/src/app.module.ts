import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthModule } from './health/health.module';
import { DatabaseModule } from './database/database.module';
import { ContentModule } from './contexts/content/content.module';
import { CatalogModule } from './contexts/catalog/catalog.module';
import { OutboxModule } from './system/outbox/outbox.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env'] }),
    DatabaseModule,
    ContentModule,
    CatalogModule,
    OutboxModule,
    HealthModule,
  ],
})
export class AppModule {}
