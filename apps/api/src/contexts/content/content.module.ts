import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryModule } from '../inventory/inventory.module';
import { ProductEntity } from './infrastructure/db/product.entity';
import { ProductVariantEntity } from './infrastructure/db/product-variant.entity';
import { ProductStoneEntity } from './infrastructure/db/product-stone.entity';
import { ProductImageEntity } from './infrastructure/db/product-image.entity';
import { ProductRevisionEntity } from './infrastructure/db/product-revision.entity';
import { MediaAssetEntity } from './infrastructure/db/media-asset.entity';
import { CollectionEntity } from './infrastructure/db/collection.entity';
import { AuthModule } from '../../system/auth/auth.module';
import { ContentController } from './api/content.controller';
import { AdminContentController } from './api/admin-content.controller';
import { AdminMediaController } from './api/admin-media.controller';
import { ProductReadQuery } from './application/queries/product-read.query';
import { ContentPublicApi } from './public-api';
import { SaveDraftHandler } from './application/commands/save-draft.handler';
import { PublishProductHandler } from './application/commands/publish-product.handler';
import { RestoreRevisionHandler } from './application/commands/restore-revision.handler';
import { RequestUploadHandler } from './application/commands/request-upload.handler';
import { RegisterAssetHandler } from './application/commands/register-asset.handler';
import { DeleteAssetHandler } from './application/commands/delete-asset.handler';
import { UpdateAssetAltHandler } from './application/commands/update-asset-alt.handler';
import { MediaReadQuery } from './application/queries/media-read.query';
import { MEDIA_STORAGE } from './domain/ports/media-storage.port';
import { PRODUCT_REPOSITORIES } from './domain/repositories/product.repository';
import { TypeOrmProductRepositoryFactory } from './infrastructure/db/product-repository.factory';
import { S3MediaStorage } from './infrastructure/adapters/r2/s3-media-storage.adapter';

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
    AuthModule,
  ],
  controllers: [
    ContentController,
    AdminContentController,
    AdminMediaController,
  ],
  providers: [
    {
      provide: MEDIA_STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new S3MediaStorage({
          bucket: config.getOrThrow<string>('R2_BUCKET_MEDIA'),
          accountId: config.getOrThrow<string>('R2_ACCOUNT_ID'),
          accessKeyId: config.getOrThrow<string>('R2_MEDIA_ACCESS_KEY_ID'),
          secretAccessKey: config.getOrThrow<string>(
            'R2_MEDIA_SECRET_ACCESS_KEY',
          ),
          endpoint: config.get<string>('R2_ENDPOINT'),
          publicBaseUrl: config.get<string>('NEXT_PUBLIC_CDN_BASE_URL'),
        }),
    },
    {
      provide: PRODUCT_REPOSITORIES,
      useClass: TypeOrmProductRepositoryFactory,
    },
    ProductReadQuery,
    ContentPublicApi,
    SaveDraftHandler,
    PublishProductHandler,
    RestoreRevisionHandler,
    RequestUploadHandler,
    RegisterAssetHandler,
    DeleteAssetHandler,
    UpdateAssetAltHandler,
    MediaReadQuery,
  ],
  exports: [
    ProductReadQuery,
    ContentPublicApi,
    SaveDraftHandler,
    PublishProductHandler,
    RequestUploadHandler,
    RegisterAssetHandler,
    MEDIA_STORAGE,
  ],
})
export class ContentModule {}
