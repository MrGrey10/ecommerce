import { z } from 'zod';
import type { DomainEvent } from '../../../../system/ddd/aggregate-root';
import { newUuid } from '../../../../system/ddd/uuid';

export const orderPaidPayloadSchema = z.object({
  orderId: z.uuid(),
  orderNumber: z.string(),
  totalUah: z.number().int(),
  provider: z.string(),
  reference: z.string(),
});

export type OrderPaidPayload = z.infer<typeof orderPaidPayloadSchema>;

export class OrderPaidEvent implements DomainEvent<OrderPaidPayload> {
  readonly id = newUuid();
  readonly name = 'order.paid';
  readonly occurredAt = new Date();
  readonly payload: OrderPaidPayload;

  constructor(payload: OrderPaidPayload) {
    this.payload = orderPaidPayloadSchema.parse(payload);
  }
}
