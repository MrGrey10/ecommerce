import { randomUUID } from 'node:crypto';
import appDataSource from '../src/database/data-source';
import { InventoryPublicApi } from '../src/contexts/inventory/public-api';
import { StockInsufficientError } from '../src/contexts/inventory/stock-insufficient.error';

describe('InventoryPublicApi reservations', () => {
  let inventory: InventoryPublicApi;

  const sku = () => `AM-${randomUUID().slice(0, 8).toUpperCase()}`;

  const stockItem = async (
    count: number,
    isMadeToOrder = false,
  ): Promise<string> => {
    const created = sku();
    await appDataSource.query(
      `INSERT INTO inventory.stock_item (sku, stock_count, reserved_count, is_made_to_order)
       VALUES ($1, $2, 0, $3)`,
      [created, count, isMadeToOrder],
    );

    return created;
  };

  const counts = async (
    target: string,
  ): Promise<{ stock: number; reserved: number }> => {
    const rows = await appDataSource.query<
      { stock_count: number; reserved_count: number }[]
    >(
      'SELECT stock_count, reserved_count FROM inventory.stock_item WHERE sku = $1',
      [target],
    );

    return { stock: rows[0].stock_count, reserved: rows[0].reserved_count };
  };

  beforeAll(async () => {
    await appDataSource.initialize();
    inventory = new InventoryPublicApi(appDataSource.manager);
  });

  afterAll(async () => {
    await appDataSource.query('TRUNCATE inventory.reservation');
    await appDataSource.query('TRUNCATE inventory.stock_item CASCADE');
    await appDataSource.destroy();
  });

  it('holds stock without spending it', async () => {
    const target = await stockItem(5);
    const orderId = randomUUID();

    await inventory.reserve(orderId, [{ sku: target, quantity: 2 }]);

    expect(await counts(target)).toEqual({ stock: 5, reserved: 2 });
  });

  it('refuses more than is left, and holds nothing', async () => {
    const target = await stockItem(1);
    const orderId = randomUUID();

    await expect(
      inventory.reserve(orderId, [{ sku: target, quantity: 2 }]),
    ).rejects.toBeInstanceOf(StockInsufficientError);

    expect(await counts(target)).toEqual({ stock: 1, reserved: 0 });
  });

  it('counts what is already held against the next reservation', async () => {
    const target = await stockItem(3);

    await inventory.reserve(randomUUID(), [{ sku: target, quantity: 2 }]);

    await expect(
      inventory.reserve(randomUUID(), [{ sku: target, quantity: 2 }]),
    ).rejects.toBeInstanceOf(StockInsufficientError);
  });

  it('reserves nothing for a made to order sku', async () => {
    const target = await stockItem(0, true);
    const orderId = randomUUID();

    await inventory.reserve(orderId, [{ sku: target, quantity: 4 }]);

    expect(await counts(target)).toEqual({ stock: 0, reserved: 0 });
  });

  it('gives back exactly what an order held', async () => {
    const target = await stockItem(5);
    const orderId = randomUUID();
    await inventory.reserve(orderId, [{ sku: target, quantity: 3 }]);

    await inventory.release(orderId);

    expect(await counts(target)).toEqual({ stock: 5, reserved: 0 });
  });

  it('spends the stock when a reservation is committed', async () => {
    const target = await stockItem(5);
    const orderId = randomUUID();
    await inventory.reserve(orderId, [{ sku: target, quantity: 3 }]);

    await inventory.commit(orderId);

    expect(await counts(target)).toEqual({ stock: 2, reserved: 0 });
  });

  it('is safe to release an order that holds nothing', async () => {
    await expect(inventory.release(randomUUID())).resolves.toBeUndefined();
  });
});
