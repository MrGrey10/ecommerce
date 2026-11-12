import type { EntityManager } from 'typeorm';

export type PaymentExceptionReason = 'order_not_pending' | 'amount_mismatch';

export interface PaymentExceptionEntry {
  provider: string;
  eventId: string;
  orderId: string;
  reference: string;
  amountUah: number;
  currency: string;
  reason: PaymentExceptionReason;
  payload: Record<string, unknown>;
}

export interface PaymentExceptionRow {
  id: string;
  provider: string;
  eventId: string;
  orderId: string | null;
  reference: string;
  amountUah: number;
  currency: string;
  reason: PaymentExceptionReason;
  payload: Record<string, unknown>;
  recordedAt: Date;
}

export class PaymentExceptions {
  constructor(private readonly manager: EntityManager) {}

  async record(entry: PaymentExceptionEntry): Promise<void> {
    await this.manager.query(
      `INSERT INTO orders.payment_exception
         (provider, event_id, order_id, reference, amount_uah, currency, reason, payload)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (provider, event_id) DO NOTHING`,
      [
        entry.provider,
        entry.eventId,
        entry.orderId,
        entry.reference,
        entry.amountUah,
        entry.currency,
        entry.reason,
        JSON.stringify(entry.payload),
      ],
    );
  }

  async list(limit: number): Promise<PaymentExceptionRow[]> {
    return this.manager.query<PaymentExceptionRow[]>(
      `SELECT id, provider, event_id AS "eventId", order_id AS "orderId", reference,
              amount_uah AS "amountUah", currency, reason, payload, recorded_at AS "recordedAt"
       FROM orders.payment_exception
       ORDER BY recorded_at DESC
       LIMIT $1`,
      [limit],
    );
  }
}
