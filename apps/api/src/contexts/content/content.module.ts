import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryModule } from '../inventory/inventory.module';
import { ProductEntity } from './infrastructure/db/product.entity';
import { ProductVariantEntity } from './infrastructure/db/product-variant.entity';
import { ProductStoneEntity } from './infrastructure/db/product-stone.entity';
import { ProductImageEntity } from './infrastructure/db/product-image.entity';
import { ProductRevisionEntity } from './infrastructure/db/product-revision.entity';
import { MediaAssetEntity } from './infrastructure/db/media-asset.entity';
import { CollectionEntity } from './infrastructure/db/collection.entity';
import { SaveDraftHandler } from './application/commands/save-draft.handler';
import { PublishProductHandler } from './application/commands/publish-product.handler';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProductEntity,
      ProductVariantEntity,
      ProductStoneEntity,
      ProductImageEntity,
      ProductRevisionEntity,
      MediaAssetEntity,
      CollectionEntity,
    ]),
    InventoryModule,
  ],
  providers: [SaveDraftHandler, PublishProductHandler],
  exports: [SaveDraftHandler, PublishProductHandler],
})
export class ContentModule {}
