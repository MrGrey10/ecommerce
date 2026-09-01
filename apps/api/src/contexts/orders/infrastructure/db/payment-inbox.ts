import type { EntityManager } from 'typeorm';

export interface InboxEntry {
  provider: string;
  eventId: string;
  orderId: string;
  status: string;
  amountUah: number;
  payload: Record<string, unknown>;
}

export class PaymentInbox {
  constructor(private readonly manager: EntityManager) {}

  async record(entry: InboxEntry): Promise<boolean> {
    const rows = await this.manager.query<{ id: string }[]>(
      `INSERT INTO orders.processed_event (provider, event_id, order_id, status, amount_uah, payload)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (provider, event_id) DO NOTHING
       RETURNING id`,
      [
        entry.provider,
        entry.eventId,
        entry.orderId,
        entry.status,
        entry.amountUah,
        JSON.stringify(entry.payload),
      ],
    );

    return rows.length > 0;
  }
}
