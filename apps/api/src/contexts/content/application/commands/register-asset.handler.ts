import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  registerAssetRequestSchema,
  type RegisterAssetRequest,
} from '@art-mento/shared-types';
import { AssetNotFoundError } from '../../domain/errors/asset-not-found.error';
import { AssetObjectMissingError } from '../../domain/errors/asset-object-missing.error';
import { InvalidContentError } from '../../domain/errors/invalid-content.error';
import {
  MEDIA_STORAGE,
  type MediaStorage,
} from '../../domain/ports/media-storage.port';
import { MediaAssetEntity } from '../../infrastructure/db/media-asset.entity';

@Injectable()
export class RegisterAssetHandler {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(MEDIA_STORAGE) private readonly storage: MediaStorage,
  ) {}

  async execute(request: RegisterAssetRequest): Promise<MediaAssetEntity> {
    const parsed = registerAssetRequestSchema.safeParse(request);

    if (!parsed.success) {
      throw new InvalidContentError(
        parsed.error.issues.map((issue) => ({
          path: issue.path.map(String).join('.'),
          message: issue.message,
        })),
      );
    }

    const assets = this.dataSource.getRepository(MediaAssetEntity);
    const asset = await assets.findOneBy({ id: parsed.data.assetId });

    if (!asset) {
      throw new AssetNotFoundError(parsed.data.assetId);
    }

    const stored = await this.storage.head(asset.key);

    if (!stored) {
      throw new AssetObjectMissingError(
        asset.key,
        'the object is not in the bucket',
      );
    }

    if (stored.bytes !== asset.bytes) {
      throw new AssetObjectMissingError(
        asset.key,
        `the stored object is ${stored.bytes} bytes, the upload declared ${asset.bytes}`,
      );
    }

    asset.width = parsed.data.width;
    asset.height = parsed.data.height;
    asset.lqip = parsed.data.lqip ?? asset.lqip;
    asset.alt = parsed.data.alt ?? asset.alt;
    asset.ready = true;

    return assets.save(asset);
  }
}
