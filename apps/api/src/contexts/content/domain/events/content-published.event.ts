import { z } from 'zod';
import type { DomainEvent } from '../../../../system/ddd/aggregate-root';
import { newUuid } from '../../../../system/ddd/uuid';

export const contentPublishedPayloadSchema = z.object({
  productId: z.string().uuid(),
  slug: z.string(),
  skus: z.array(z.string()),
});

export type ContentPublishedPayload = z.infer<
  typeof contentPublishedPayloadSchema
>;

export class ContentPublishedEvent implements DomainEvent<ContentPublishedPayload> {
  readonly id = newUuid();
  readonly name = 'content.published';
  readonly occurredAt = new Date();
  readonly payload: ContentPublishedPayload;

  constructor(payload: ContentPublishedPayload) {
    this.payload = contentPublishedPayloadSchema.parse(payload);
  }
}
