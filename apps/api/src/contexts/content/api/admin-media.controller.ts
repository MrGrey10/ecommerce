import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import {
  localizedStringSchema,
  registerAssetRequestSchema,
  uploadUrlRequestSchema,
  type RegisterAssetRequest,
  type UploadUrlRequest,
} from '@art-mento/shared-types';
import { AdminGuard } from '../../../system/auth/admin.guard';
import { ZodBodyPipe } from '../../../system/http/zod-body.pipe';
import { RegisterAssetHandler } from '../application/commands/register-asset.handler';
import { RequestUploadHandler } from '../application/commands/request-upload.handler';
import { DeleteAssetHandler } from '../application/commands/delete-asset.handler';
import { UpdateAssetAltHandler } from '../application/commands/update-asset-alt.handler';
import { MediaReadQuery } from '../application/queries/media-read.query';

const altRequestSchema = z.object({ alt: localizedStringSchema });

@Controller('admin/media')
@UseGuards(AdminGuard)
export class AdminMediaController {
  constructor(
    private readonly requestUpload: RequestUploadHandler,
    private readonly registerAsset: RegisterAssetHandler,
    private readonly deleteAsset: DeleteAssetHandler,
    private readonly updateAlt: UpdateAssetAltHandler,
    private readonly assets: MediaReadQuery,
  ) {}

  @Get()
  list() {
    return this.assets.list();
  }

  @Patch(':id')
  async alt(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodBodyPipe(altRequestSchema))
    body: { alt: { uk: string; en: string } },
  ) {
    const asset = await this.updateAlt.execute(id, body.alt);

    return { id: asset.id, key: asset.key, alt: asset.alt };
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.deleteAsset.execute(id);
  }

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
