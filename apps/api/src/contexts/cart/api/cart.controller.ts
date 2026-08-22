import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { z } from 'zod';
import {
  cartLineInputSchema,
  cartQuantitySchema,
  type CartLineInput,
  type CartView,
} from '@art-mento/shared-types';
import { ZodBodyPipe } from '../../../system/http/zod-body.pipe';
import { CartService } from '../cart.service';

const quantityBodySchema = z.object({ quantity: cartQuantitySchema });

type QuantityBody = z.infer<typeof quantityBodySchema>;

@Controller('cart')
export class CartController {
  constructor(private readonly carts: CartService) {}

  @Get()
  read(@Headers('x-cart-session') sessionId?: string): Promise<CartView> {
    return this.carts.read(this.session(sessionId));
  }

  @Post('items')
  @HttpCode(200)
  add(
    @Body(new ZodBodyPipe(cartLineInputSchema)) body: CartLineInput,
    @Headers('x-cart-session') sessionId?: string,
  ): Promise<CartView> {
    return this.carts.add(this.session(sessionId), body.sku, body.quantity);
  }

  @Patch('items/:sku')
  setQuantity(
    @Param('sku') sku: string,
    @Body(new ZodBodyPipe(quantityBodySchema)) body: QuantityBody,
    @Headers('x-cart-session') sessionId?: string,
  ): Promise<CartView> {
    return this.carts.setQuantity(this.session(sessionId), sku, body.quantity);
  }

  @Delete('items/:sku')
  remove(
    @Param('sku') sku: string,
    @Headers('x-cart-session') sessionId?: string,
  ): Promise<CartView> {
    return this.carts.remove(this.session(sessionId), sku);
  }

  @Delete()
  clear(@Headers('x-cart-session') sessionId?: string): Promise<CartView> {
    return this.carts.clear(this.session(sessionId));
  }

  private session(sessionId?: string): string {
    if (!sessionId || sessionId.trim().length === 0) {
      throw new BadRequestException('x-cart-session is required');
    }

    return sessionId.trim();
  }
}
