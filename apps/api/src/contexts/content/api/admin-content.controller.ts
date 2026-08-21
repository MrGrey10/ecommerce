import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  productDraftInputSchema,
  type ProductDraftInput,
} from '@art-mento/shared-types';
import { AdminGuard } from '../../../system/auth/admin.guard';
import { TokenService } from '../../../system/auth/token.service';
import { ZodBodyPipe } from '../../../system/http/zod-body.pipe';
import { PublishProductHandler } from '../application/commands/publish-product.handler';
import { RestoreRevisionHandler } from '../application/commands/restore-revision.handler';
import { SaveDraftHandler } from '../application/commands/save-draft.handler';
import { ProductReadQuery } from '../application/queries/product-read.query';

const draftPipe = new ZodBodyPipe(productDraftInputSchema);

@Controller('admin/content/products')
@UseGuards(AdminGuard)
export class AdminContentController {
  constructor(
    private readonly saveDraft: SaveDraftHandler,
    private readonly publishProduct: PublishProductHandler,
    private readonly restoreRevision: RestoreRevisionHandler,
    private readonly products: ProductReadQuery,
    private readonly tokens: TokenService,
  ) {}

  @Get()
  list(@Query('status') status?: string, @Query('search') search?: string) {
    return this.products.listForAdmin({ status, search });
  }

  @Get(':id')
  byId(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.findAnyById(id);
  }

  @Get(':id/revisions')
  revisions(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.listRevisions(id);
  }

  @Post(':id/revisions/:revisionId/restore')
  @HttpCode(200)
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('revisionId', ParseUUIDPipe) revisionId: string,
  ) {
    return this.restoreRevision.execute({ productId: id, revisionId });
  }

  @Post()
  create(@Body(draftPipe) input: ProductDraftInput) {
    return this.saveDraft.execute({ input });
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(draftPipe) input: ProductDraftInput,
  ) {
    return this.saveDraft.execute({ productId: id, input });
  }

  @Post(':id/publish')
  @HttpCode(200)
  publish(@Param('id', ParseUUIDPipe) id: string) {
    return this.publishProduct.execute({ productId: id });
  }

  @Post(':id/preview-token')
  previewToken(@Param('id', ParseUUIDPipe) id: string) {
    return { token: this.tokens.signPreviewToken(id), expiresInSeconds: 600 };
  }
}
