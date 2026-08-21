import {
  Controller,
  Get,
  Param,
  Query,
  UnauthorizedException,
  ParseUUIDPipe,
} from '@nestjs/common';
import type { ProductDocument, ProductListItem } from '@art-mento/shared-types';
import { TokenService } from '../../../system/auth/token.service';
import { ProductReadQuery } from '../application/queries/product-read.query';

@Controller('content')
export class ContentController {
  constructor(
    private readonly products: ProductReadQuery,
    private readonly tokens: TokenService,
  ) {}

  @Get('products')
  list(): Promise<ProductListItem[]> {
    return this.products.listPublished();
  }

  @Get('products/:slug')
  bySlug(@Param('slug') slug: string): Promise<ProductDocument> {
    return this.products.findPublishedBySlug(slug);
  }

  @Get('preview/products/:id')
  preview(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('token') token?: string,
  ): Promise<ProductDocument> {
    if (!token || !this.tokens.verifyPreviewToken(token, id)) {
      throw new UnauthorizedException('a valid preview token is required');
    }

    return this.products.findAnyById(id);
  }
}
