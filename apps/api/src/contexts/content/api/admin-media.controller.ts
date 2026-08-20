import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  registerAssetRequestSchema,
  uploadUrlRequestSchema,
  type RegisterAssetRequest,
  type UploadUrlRequest,
} from '@art-mento/shared-types';
import { AdminGuard } from '../../../system/auth/admin.guard';
import { ZodBodyPipe } from '../../../system/http/zod-body.pipe';
import { RegisterAssetHandler } from '../application/commands/register-asset.handler';
import { RequestUploadHandler } from '../application/commands/request-upload.handler';

@Controller('admin/media')
@UseGuards(AdminGuard)
export class AdminMediaController {
  constructor(
    private readonly requestUpload: RequestUploadHandler,
    private readonly registerAsset: RegisterAssetHandler,
  ) {}

  @Post('upload-url')
  presign(
    @Body(new ZodBodyPipe(uploadUrlRequestSchema)) request: UploadUrlRequest,
  ) {
    return this.requestUpload.execute(request);
  }

  @Post('register')
  async register(
    @Body(new ZodBodyPipe(registerAssetRequestSchema))
    request: RegisterAssetRequest,
  ) {
    const asset = await this.registerAsset.execute(request);

    return {
      id: asset.id,
      key: asset.key,
      mime: asset.mime,
      width: asset.width,
      height: asset.height,
      lqip: asset.lqip,
      alt: asset.alt,
      ready: asset.ready,
    };
  }
}
