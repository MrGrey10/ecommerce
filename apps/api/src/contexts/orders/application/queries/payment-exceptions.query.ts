import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { PaymentExceptionView } from '@art-mento/shared-types';

const LIMIT = 100;

interface Row extends Omit<PaymentExceptionView, 'recordedAt'> {
  recordedAt: Date;
}

@Injectable()
export class PaymentExceptionsQuery {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async list(): Promise<PaymentExceptionView[]> {
    const rows = await this.dataSource.query<Row[]>(
      `SELECT e.provider, e.reference, o.order_number AS "orderNumber",
              e.amount_uah AS "amountUah", e.currency, e.reason,
              e.recorded_at AS "recordedAt"
       FROM orders.payment_exception e
       LEFT JOIN orders."order" o ON o.id = e.order_id
       ORDER BY e.recorded_at DESC
       LIMIT $1`,
      [LIMIT],
    );

    return rows.map((row) => ({
      ...row,
      recordedAt: row.recordedAt.toISOString(),
    }));
  }
}
