import type { EntityManager } from 'typeorm';
import { StockItemEntity } from './infrastructure/db/stock-item.entity';

export interface Availability {
  sku: string;
  available: number;
  isMadeToOrder: boolean;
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
}
