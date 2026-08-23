import type { DeliveryMethod, OrderStatus } from '@art-mento/shared-types';
import {
  Order,
  type OrderLineProps,
} from '../../../domain/entities/order.aggregate';
import { OrderEntity } from '../order.entity';
import { OrderLineEntity } from '../order-line.entity';

export const toEntity = (order: Order): OrderEntity => {
  const props = order.toProps();
  const entity = new OrderEntity();

  entity.id = props.id;
  entity.orderNumber = props.orderNumber;
  entity.status = props.status;
  entity.channel = props.channel;
  entity.currency = 'UAH';
  entity.subtotalUah = props.subtotalUah;
  entity.shippingUah = props.shippingUah;
  entity.totalUah = props.totalUah;
  entity.deliveryMethod = props.deliveryMethod;
  entity.deliveryAddress = props.deliveryAddress;
  entity.customerName = props.customerName;
  entity.customerPhone = props.customerPhone;
  entity.customerEmail = props.customerEmail ?? null;
  entity.idempotencyKey = props.idempotencyKey;
  entity.confirmationToken = props.confirmationToken;
  entity.paymentProvider = props.paymentProvider;
  entity.paymentReference = props.paymentReference;
  entity.reservedUntil = props.reservedUntil;
  entity.placedAt = props.placedAt;

  return entity;
};

export const toLineEntities = (order: Order): OrderLineEntity[] =>
  order.toProps().lines.map((line) => {
    const entity = new OrderLineEntity();

    entity.orderId = order.id;
    entity.sku = line.sku;
    entity.quantity = line.quantity;
    entity.unitPriceUah = line.unitPriceUah;
    entity.lineTotalUah = line.unitPriceUah * line.quantity;
    entity.specSnapshot = line.specSnapshot;

    return entity;
  });

export const toAggregate = (
  entity: OrderEntity,
  lines: OrderLineEntity[],
): Order =>
  Order.restore({
    id: entity.id,
    orderNumber: entity.orderNumber,
    status: entity.status as OrderStatus,
    channel: entity.channel,
    confirmationToken: entity.confirmationToken,
    lines: lines.map<OrderLineProps>((line) => ({
      sku: line.sku,
      quantity: line.quantity,
      unitPriceUah: line.unitPriceUah,
      specSnapshot: line.specSnapshot,
    })),
    subtotalUah: entity.subtotalUah,
    shippingUah: entity.shippingUah,
    totalUah: entity.totalUah,
    deliveryMethod: entity.deliveryMethod as DeliveryMethod,
    deliveryAddress: entity.deliveryAddress,
    customerName: entity.customerName,
    customerPhone: entity.customerPhone,
    customerEmail: entity.customerEmail,
    idempotencyKey: entity.idempotencyKey,
    paymentProvider: entity.paymentProvider,
    paymentReference: entity.paymentReference,
    reservedUntil: entity.reservedUntil,
    placedAt: entity.placedAt,
  });
