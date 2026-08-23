import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import {
  DELIVERY_METHODS,
  ORDER_RESERVATION_MINUTES,
  type PlaceOrderInput,
} from '@art-mento/shared-types';
import { CartPublicApi } from '../../../cart/public-api';
import { CatalogPublicApi } from '../../../catalog/public-api';
import { InventoryPublicApi } from '../../../inventory/public-api';
import { OutboxService } from '../../../../system/outbox/outbox.service';
import { Order } from '../../domain/entities/order.aggregate';
import { EmptyCartError } from '../../domain/errors/empty-cart.error';
import {
  PriceChangedError,
  type PriceChangedLine,
} from '../../domain/errors/price-changed.error';
import {
  ORDER_REPOSITORIES,
  type OrderRepositoryFactory,
} from '../../domain/repositories/order.repository';

export interface PlaceOrderCommand {
  sessionId: string;
  input: PlaceOrderInput;
}

@Injectable()
export class PlaceOrderHandler {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ORDER_REPOSITORIES)
    private readonly repositories: OrderRepositoryFactory<EntityManager>,
    private readonly carts: CartPublicApi,
    private readonly catalog: CatalogPublicApi,
  ) {}

  async execute({
    sessionId,
    input,
  }: PlaceOrderCommand): Promise<{ id: string; replayed: boolean }> {
    const existing = await this.repositories
      .forScope(this.dataSource.manager)
      .findByIdempotencyKey(input.idempotencyKey);

    if (existing) {
      return { id: existing.id, replayed: true };
    }

    const cart = await this.carts.read(sessionId);

    if (cart.lines.length === 0) {
      throw new EmptyCartError();
    }

    const shippingUah = DELIVERY_METHODS[input.deliveryMethod].priceUah;

    const id = await this.dataSource.transaction(async (manager) => {
      const repository = this.repositories.forScope(manager);
      const priced = await this.catalog.snapshotLines(
        cart.lines.map((line) => line.sku),
      );

      const changed: PriceChangedLine[] = [];
      const lines = cart.lines.map((line) => {
        const match = priced.find((candidate) => candidate.sku === line.sku);

        if (!match) {
          changed.push({ sku: line.sku, wasUah: line.unitPriceUah, nowUah: 0 });

          return null;
        }

        if (match.priceUah !== line.unitPriceUah) {
          changed.push({
            sku: line.sku,
            wasUah: line.unitPriceUah,
            nowUah: match.priceUah,
          });
        }

        return {
          sku: line.sku,
          quantity: line.quantity,
          unitPriceUah: match.priceUah,
          specSnapshot: {
            slug: match.slug,
            name: match.name,
            metal: match.metal,
            metalColor: match.metalColor,
            size: match.size,
            fineness: match.fineness,
            hasAssayMark: match.hasAssayMark,
            weightGrams: match.weightGrams,
            stones: match.stones,
          },
        };
      });

      const subtotal = lines.reduce(
        (total, line) => total + (line ? line.unitPriceUah * line.quantity : 0),
        0,
      );

      if (
        changed.length > 0 ||
        subtotal + shippingUah !== input.expectedTotalUah
      ) {
        throw new PriceChangedError(
          changed,
          input.expectedTotalUah,
          subtotal + shippingUah,
        );
      }

      const placedAt = new Date();
      const order = Order.place({
        orderNumber: await repository.nextNumber(placedAt.getUTCFullYear()),
        channel: 'checkout',
        lines: lines.filter(
          (line): line is NonNullable<typeof line> => line !== null,
        ),
        shippingUah,
        deliveryMethod: input.deliveryMethod,
        deliveryAddress: input.deliveryAddress,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerEmail: input.customerEmail ?? null,
        reservedUntil: new Date(
          placedAt.getTime() + ORDER_RESERVATION_MINUTES * 60_000,
        ),
        placedAt,
        idempotencyKey: input.idempotencyKey,
      });

      await new InventoryPublicApi(manager).reserve(
        order.id,
        order
          .toProps()
          .lines.map((line) => ({ sku: line.sku, quantity: line.quantity })),
      );

      await repository.save(order);
      await new OutboxService(manager).add(order.pullEvents());

      return order.id;
    });

    await this.carts.clear(sessionId);

    return { id, replayed: false };
  }
}
