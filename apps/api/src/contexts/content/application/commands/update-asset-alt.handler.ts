import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { LocalizedString } from '@art-mento/shared-types';
import { AssetNotFoundError } from '../../domain/errors/asset-not-found.error';
import { MediaAssetEntity } from '../../infrastructure/db/media-asset.entity';

@Injectable()
export class UpdateAssetAltHandler {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async execute(
    assetId: string,
    alt: LocalizedString,
  ): Promise<MediaAssetEntity> {
    const assets = this.dataSource.getRepository(MediaAssetEntity);
    const asset = await assets.findOne({ where: { id: assetId } });

    if (!asset) {
      throw new AssetNotFoundError(assetId);
    }

    asset.alt = alt;

    return assets.save(asset);
  }
}
