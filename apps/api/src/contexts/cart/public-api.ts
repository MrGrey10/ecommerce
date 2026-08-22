import { Injectable } from '@nestjs/common';
import type { CartView } from '@art-mento/shared-types';
import { CartService } from './cart.service';

@Injectable()
export class CartPublicApi {
  constructor(private readonly carts: CartService) {}

  read(sessionId: string): Promise<CartView> {
    return this.carts.read(sessionId);
  }

  clear(sessionId: string): Promise<CartView> {
    return this.carts.clear(sessionId);
  }
}
