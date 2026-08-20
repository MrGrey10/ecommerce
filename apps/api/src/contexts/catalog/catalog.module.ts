import { Module } from '@nestjs/common';
import { ContentModule } from '../content/content.module';
import { InventoryModule } from '../inventory/inventory.module';
import { CatalogController } from './catalog.controller';

@Module({
  imports: [ContentModule, InventoryModule],
  controllers: [CatalogController],
})
export class CatalogModule {}
