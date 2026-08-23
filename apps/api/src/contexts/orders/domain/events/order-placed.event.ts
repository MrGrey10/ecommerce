import { z } from 'zod';
import type { DomainEvent } from '../../../../system/ddd/aggregate-root';
import { newUuid } from '../../../../system/ddd/uuid';

export const orderPlacedPayloadSchema = z.object({
  orderId: z.uuid(),
  orderNumber: z.string(),
  totalUah: z.number().int(),
  skus: z.array(z.string()),
});

export type OrderPlacedPayload = z.infer<typeof orderPlacedPayloadSchema>;

export class OrderPlacedEvent implements DomainEvent<OrderPlacedPayload> {
  readonly id = newUuid();
  readonly name = 'order.placed';
  readonly occurredAt = new Date();
  readonly payload: OrderPlacedPayload;

  constructor(payload: OrderPlacedPayload) {
    this.payload = orderPlacedPayloadSchema.parse(payload);
  }
}
