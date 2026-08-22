import { Inject, Injectable } from '@nestjs/common';
import {
  CART_MAX_LINES,
  CART_MAX_QUANTITY,
  type CartView,
} from '@art-mento/shared-types';
import { CatalogPublicApi } from '../catalog/public-api';
import { SkuNotInCatalogError } from '../../system/errors/sku-not-in-catalog.error';
import { ValidationFailedError } from '../../system/errors/validation-failed.error';
import { priceCart } from './cart.pricing';
import {
  CART_STORE,
  type CartStore,
  type StoredCart,
} from './domain/ports/cart-store.port';
import { CartLineNotInCartError } from './cart-line-not-in-cart.error';

const emptyCart = (): StoredCart => ({
  lines: [],
  updatedAt: new Date().toISOString(),
});

@Injectable()
export class CartService {
  constructor(
    @Inject(CART_STORE) private readonly store: CartStore,
    private readonly catalog: CatalogPublicApi,
  ) {}

  async read(sessionId: string): Promise<CartView> {
    const cart = (await this.store.read(sessionId)) ?? emptyCart();

    return this.view(cart);
  }

  async add(
    sessionId: string,
    sku: string,
    quantity: number,
  ): Promise<CartView> {
    const [priced] = await this.catalog.pricedLines([sku]);

    if (!priced) {
      throw new SkuNotInCatalogError([sku]);
    }

    const cart = (await this.store.read(sessionId)) ?? emptyCart();
    const existing = cart.lines.find((line) => line.sku === sku);

    if (!existing && cart.lines.length >= CART_MAX_LINES) {
      throw new ValidationFailedError([
        {
          path: 'lines',
          message: `a cart holds at most ${CART_MAX_LINES} lines`,
        },
      ]);
    }

    const wanted = (existing?.quantity ?? 0) + quantity;

    if (wanted > CART_MAX_QUANTITY) {
      throw new ValidationFailedError([
        {
          path: 'quantity',
          message: `at most ${CART_MAX_QUANTITY} of one article`,
        },
      ]);
    }

    const lines = existing
      ? cart.lines.map((line) =>
          line.sku === sku ? { ...line, quantity: wanted } : line,
        )
      : [
          ...cart.lines,
          {
            sku,
            quantity,
            addedPriceUah: priced.priceUah,
            addedAt: new Date().toISOString(),
          },
        ];

    return this.save(sessionId, lines);
  }

  async setQuantity(
    sessionId: string,
    sku: string,
    quantity: number,
  ): Promise<CartView> {
    const cart = await this.store.read(sessionId);
    const existing = cart?.lines.find((line) => line.sku === sku);

    if (!cart || !existing) {
      throw new CartLineNotInCartError(sku);
    }

    return this.save(
      sessionId,
      cart.lines.map((line) =>
        line.sku === sku ? { ...line, quantity } : line,
      ),
    );
  }

  async remove(sessionId: string, sku: string): Promise<CartView> {
    const cart = await this.store.read(sessionId);

    if (!cart) {
      return this.view(emptyCart());
    }

    return this.save(
      sessionId,
      cart.lines.filter((line) => line.sku !== sku),
    );
  }

  async clear(sessionId: string): Promise<CartView> {
    await this.store.clear(sessionId);

    return this.view(emptyCart());
  }

  private async save(
    sessionId: string,
    lines: StoredCart['lines'],
  ): Promise<CartView> {
    const cart: StoredCart = { lines, updatedAt: new Date().toISOString() };
    await this.store.write(sessionId, cart);

    return this.view(cart);
  }

  private async view(cart: StoredCart): Promise<CartView> {
    const priced = await this.catalog.pricedLines(
      cart.lines.map((line) => line.sku),
    );

    return priceCart(cart, priced);
  }
}
