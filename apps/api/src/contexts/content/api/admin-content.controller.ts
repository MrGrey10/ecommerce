import {
  Body,
  Controller,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  productDraftInputSchema,
  type ProductDraftInput,
} from '@art-mento/shared-types';
import { AdminGuard } from '../../../system/auth/admin.guard';
import { ZodBodyPipe } from '../../../system/http/zod-body.pipe';
import { PublishProductHandler } from '../application/commands/publish-product.handler';
import { SaveDraftHandler } from '../application/commands/save-draft.handler';

const draftPipe = new ZodBodyPipe(productDraftInputSchema);

@Controller('admin/content/products')
@UseGuards(AdminGuard)
export class AdminContentController {
  constructor(
    private readonly saveDraft: SaveDraftHandler,
    private readonly publishProduct: PublishProductHandler,
  ) {}

  @Post()
  create(@Body(draftPipe) input: ProductDraftInput) {
    return this.saveDraft.execute({ input });
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body(draftPipe) input: ProductDraftInput) {
    return this.saveDraft.execute({ productId: id, input });
  }

  @Post(':id/publish')
  @HttpCode(200)
  publish(@Param('id') id: string) {
    return this.publishProduct.execute({ productId: id });
  }
}
