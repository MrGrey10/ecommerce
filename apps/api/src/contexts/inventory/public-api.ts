import type { EntityManager } from 'typeorm';
import { StockItemEntity } from './infrastructure/db/stock-item.entity';
import { StockInsufficientError } from './stock-insufficient.error';

export interface Availability {
  sku: string;
  available: number;
  isMadeToOrder: boolean;
}

export interface ReservationLine {
  sku: string;
  quantity: number;
}

interface StockRow {
  sku: string;
  stock_count: number;
  reserved_count: number;
  is_made_to_order: boolean;
}

export interface EnsureStockItemsCommand {
  skus: string[];
  isMadeToOrder: boolean;
}

export class InventoryPublicApi {
  constructor(private readonly manager: EntityManager) {}

  async ensureStockItems({
    skus,
    isMadeToOrder,
  }: EnsureStockItemsCommand): Promise<void> {
    if (skus.length === 0) {
      return;
    }

    await this.manager.query(
      `INSERT INTO inventory.stock_item (sku, stock_count, reserved_count, is_made_to_order)
       SELECT sku, 0, 0, $2 FROM unnest($1::varchar[]) AS sku
       ON CONFLICT (sku) DO UPDATE SET is_made_to_order = $2, updated_at = now()`,
      [skus, isMadeToOrder],
    );
  }

  async releaseStockItems(skus: string[]): Promise<void> {
    if (skus.length === 0) {
      return;
    }

    await this.manager.query(
      `DELETE FROM inventory.stock_item
       WHERE sku = ANY($1::varchar[])
         AND reserved_count = 0`,
      [skus],
    );
  }

  async getAvailability(skus: string[]): Promise<Availability[]> {
    if (skus.length === 0) {
      return [];
    }

    const rows = await this.manager.find(StockItemEntity, {
      where: skus.map((sku) => ({ sku })),
    });

    return rows.map((row) => ({
      sku: row.sku,
      available: Math.max(row.stockCount - row.reservedCount, 0),
      isMadeToOrder: row.isMadeToOrder,
    }));
  }

  async reserve(orderId: string, lines: ReservationLine[]): Promise<void> {
    if (lines.length === 0) {
      return;
    }

    const ordered = [...lines].sort((a, b) => a.sku.localeCompare(b.sku));

    const rows = await this.manager.query<StockRow[]>(
      `SELECT sku, stock_count, reserved_count, is_made_to_order
       FROM inventory.stock_item
       WHERE sku = ANY($1)
       ORDER BY sku
       FOR UPDATE`,
      [ordered.map((line) => line.sku)],
    );

    for (const line of ordered) {
      const row = rows.find((candidate) => candidate.sku === line.sku);

      if (!row) {
        throw new StockInsufficientError(line.sku, line.quantity, 0);
      }

      if (row.is_made_to_order) {
        continue;
      }

      const available = row.stock_count - row.reserved_count;

      if (available < line.quantity) {
        throw new StockInsufficientError(
          line.sku,
          line.quantity,
          Math.max(available, 0),
        );
      }

      await this.manager.query(
        `UPDATE inventory.stock_item
         SET reserved_count = reserved_count + $2, updated_at = now()
         WHERE sku = $1`,
        [line.sku, line.quantity],
      );

      await this.manager.query(
        `INSERT INTO inventory.reservation (order_id, sku, quantity)
         VALUES ($1, $2, $3)`,
        [orderId, line.sku, line.quantity],
      );
    }
  }

  async release(orderId: string): Promise<void> {
    await this.manager.query(
      `UPDATE inventory.stock_item AS s
       SET reserved_count = s.reserved_count - r.quantity, updated_at = now()
       FROM inventory.reservation AS r
       WHERE r.order_id = $1 AND r.sku = s.sku`,
      [orderId],
    );

    await this.manager.query(
      'DELETE FROM inventory.reservation WHERE order_id = $1',
      [orderId],
    );
  }

  async commit(orderId: string): Promise<void> {
    await this.manager.query(
      `UPDATE inventory.stock_item AS s
       SET stock_count = s.stock_count - r.quantity,
           reserved_count = s.reserved_count - r.quantity,
           updated_at = now()
       FROM inventory.reservation AS r
       WHERE r.order_id = $1 AND r.sku = s.sku`,
      [orderId],
    );

    await this.manager.query(
      'DELETE FROM inventory.reservation WHERE order_id = $1',
      [orderId],
    );
  }
}
