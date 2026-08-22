import { Module } from '@nestjs/common';
import { ContentModule } from '../content/content.module';
import { InventoryModule } from '../inventory/inventory.module';
import { CatalogController } from './catalog.controller';
import { CatalogPublicApi } from './public-api';

@Module({
  imports: [ContentModule, InventoryModule],
  controllers: [CatalogController],
  providers: [CatalogPublicApi],
  exports: [CatalogPublicApi],
})
export class CatalogModule {}
