import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { OrderView } from '@art-mento/shared-types';

interface OrderRow {
  id: string;
  reserved_until: Date;
  order_number: string;
  status: OrderView['status'];
  subtotal_uah: number;
  shipping_uah: number;
  total_uah: number;
  delivery_method: OrderView['delivery']['method'];
  delivery_address: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  placed_at: Date;
  lines: OrderView['lines'];
}

export interface OrderReadModel {
  id: string;
  confirmationToken: string;
  reservedUntil: Date;
  view: OrderView;
}

@Injectable()
export class GetOrderByTokenQuery {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async execute(token: string): Promise<OrderReadModel | null> {
    const rows = await this.dataSource.query<OrderRow[]>(
      `SELECT o.id, o.reserved_until, o.order_number, o.status, o.subtotal_uah, o.shipping_uah, o.total_uah,
              o.delivery_method, o.delivery_address, o.customer_name, o.customer_phone,
              o.customer_email, o.placed_at,
              COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                  'sku', l.sku,
                  'slug', l.spec_snapshot->>'slug',
                  'name', l.spec_snapshot->'name',
                  'metalColor', l.spec_snapshot->>'metalColor',
                  'size', l.spec_snapshot->>'size',
                  'quantity', l.quantity,
                  'unitPriceUah', l.unit_price_uah,
                  'lineTotalUah', l.line_total_uah
                ) ORDER BY l.sku)
                FROM orders.order_line l WHERE l.order_id = o.id
              ), '[]'::jsonb) AS lines
       FROM orders."order" o
       WHERE o.confirmation_token = $1`,
      [token],
    );

    if (rows.length === 0) {
      return null;
    }

    const row = rows[0];

    return {
      id: row.id,
      confirmationToken: token,
      reservedUntil: row.reserved_until,
      view: {
        orderNumber: row.order_number,
        status: row.status,
        lines: row.lines,
        subtotalUah: row.subtotal_uah,
        shippingUah: row.shipping_uah,
        totalUah: row.total_uah,
        currency: 'UAH',
        delivery: {
          method: row.delivery_method,
          address: row.delivery_address,
        },
        customer: {
          name: row.customer_name,
          phone: row.customer_phone,
          email: row.customer_email,
        },
        placedAt: row.placed_at.toISOString(),
      },
    };
  }
}
