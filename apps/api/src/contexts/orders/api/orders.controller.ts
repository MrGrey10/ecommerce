import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  cartSessionIdSchema,
  placeOrderInputSchema,
  type OrderByToken,
  type PlaceOrderInput,
  type PlacedOrder,
} from '@art-mento/shared-types';
import { ZodBodyPipe } from '../../../system/http/zod-body.pipe';
import { OrderNotFoundError } from '../domain/errors/order-not-found.error';
import { PlaceOrderHandler } from '../application/commands/place-order.handler';
import { GetOrderByTokenQuery } from '../application/queries/get-order-by-token.query';
import { PaymentOffer } from '../application/queries/payment-offer';
import { OrdersPublicApi } from '../public-api';

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly place: PlaceOrderHandler,
    private readonly byToken: GetOrderByTokenQuery,
    private readonly offer: PaymentOffer,
    private readonly orders: OrdersPublicApi,
  ) {}

  @Post()
  @HttpCode(201)
  async placeOrder(
    @Body(new ZodBodyPipe(placeOrderInputSchema)) input: PlaceOrderInput,
    @Res({ passthrough: true }) response: Response,
    @Headers('x-cart-session') sessionId?: string,
  ): Promise<PlacedOrder> {
    const session = cartSessionIdSchema.safeParse(sessionId?.trim());

    if (!session.success) {
      throw new BadRequestException('x-cart-session is required');
    }

    const { id, replayed } = await this.place.execute({
      sessionId: session.data,
      input,
    });

    if (replayed) {
      response.status(200);
    }

    const placed = await this.orders.findPlaced(id);

    if (!placed) {
      throw new OrderNotFoundError(id);
    }

    return placed;
  }

  @Get('by-token/:token')
  async readByToken(@Param('token') token: string): Promise<OrderByToken> {
    const read = await this.byToken.execute(token);

    if (!read) {
      throw new OrderNotFoundError(token);
    }

    return { order: read.view, payment: this.offer.for(read) };
  }
}
