import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  uploadUrlRequestSchema,
  type UploadUrlRequest,
} from '@art-mento/shared-types';
import { InvalidContentError } from '../../domain/errors/invalid-content.error';
import {
  MEDIA_STORAGE,
  type MediaStorage,
} from '../../domain/ports/media-storage.port';
import { MediaAssetEntity } from '../../infrastructure/db/media-asset.entity';

export interface RequestUploadResult {
  assetId: string;
  key: string;
  uploadUrl: string;
  expiresAt: string;
}

@Injectable()
export class RequestUploadHandler {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(MEDIA_STORAGE) private readonly storage: MediaStorage,
  ) {}

  async execute(request: UploadUrlRequest): Promise<RequestUploadResult> {
    const parsed = uploadUrlRequestSchema.safeParse(request);

    if (!parsed.success) {
      throw new InvalidContentError(
        parsed.error.issues.map((issue) => ({
          path: issue.path.map(String).join('.'),
          message: issue.message,
        })),
      );
    }

    const presigned = await this.storage.presignUpload({
      mime: parsed.data.mime,
      bytes: parsed.data.bytes,
    });

    const asset = await this.dataSource.getRepository(MediaAssetEntity).save({
      key: presigned.key,
      mime: parsed.data.mime,
      bytes: parsed.data.bytes,
      checksum: parsed.data.checksum,
      ready: false,
    });

    return {
      assetId: asset.id,
      key: presigned.key,
      uploadUrl: presigned.url,
      expiresAt: presigned.expiresAt.toISOString(),
    };
  }
}
