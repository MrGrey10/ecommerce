import type { EntityManager } from 'typeorm';

export interface PaymentAttempt {
  orderId: string;
  provider: string;
  reference: string;
  expiresAt: Date;
}

export class PaymentAttempts {
  constructor(private readonly manager: EntityManager) {}

  async record(attempt: PaymentAttempt): Promise<void> {
    await this.manager.query(
      `INSERT INTO orders.payment_attempt (order_id, provider, reference, expires_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (provider, reference) DO NOTHING`,
      [attempt.orderId, attempt.provider, attempt.reference, attempt.expiresAt],
    );
  }

  async open(orderId: string, provider: string): Promise<string[]> {
    const rows = await this.manager.query<{ reference: string }[]>(
      `SELECT reference FROM orders.payment_attempt
       WHERE order_id = $1 AND provider = $2 AND released_at IS NULL
       ORDER BY created_at`,
      [orderId, provider],
    );

    return rows.map((row) => row.reference);
  }

  async markReleased(reference: string): Promise<void> {
    await this.manager.query(
      `UPDATE orders.payment_attempt SET released_at = now()
       WHERE reference = $1 AND released_at IS NULL`,
      [reference],
    );
  }
}
