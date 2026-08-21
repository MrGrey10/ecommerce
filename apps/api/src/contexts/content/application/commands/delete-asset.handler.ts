import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AssetInUseError } from '../../domain/errors/asset-in-use.error';
import { AssetNotFoundError } from '../../domain/errors/asset-not-found.error';
import {
  MEDIA_STORAGE,
  type MediaStorage,
} from '../../domain/ports/media-storage.port';
import { MediaAssetEntity } from '../../infrastructure/db/media-asset.entity';
import { MediaReadQuery } from '../queries/media-read.query';

@Injectable()
export class DeleteAssetHandler {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(MEDIA_STORAGE) private readonly storage: MediaStorage,
    private readonly assets: MediaReadQuery,
  ) {}

  async execute(assetId: string): Promise<void> {
    const asset = await this.dataSource
      .getRepository(MediaAssetEntity)
      .findOne({ where: { id: assetId } });

    if (!asset) {
      throw new AssetNotFoundError(assetId);
    }

    const references = await this.assets.referenceCount(assetId);

    if (references > 0) {
      throw new AssetInUseError(assetId, references);
    }

    await this.dataSource.getRepository(MediaAssetEntity).delete(assetId);
    await this.storage.delete(asset.key);
  }
}
