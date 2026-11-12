import { randomUUID } from 'node:crypto';
import appDataSource from '../src/database/data-source';
import { Order } from '../src/contexts/orders/domain/entities/order.aggregate';
import { TypeOrmOrderRepositoryFactory } from '../src/contexts/orders/infrastructure/db/order.repository';

describe('order repository', () => {
  const repositories = new TypeOrmOrderRepositoryFactory();

  const place = (
    over: Partial<{ idempotencyKey: string; orderNumber: string }> = {},
  ) =>
    Order.place({
      orderNumber: 'AM-2026-0001',
      channel: 'checkout',
      lines: [
        {
          sku: 'AM-RING-W-16',
          quantity: 2,
          unitPriceUah: 4599000,
          specSnapshot: { fineness: '585' },
        },
      ],
      shippingUah: 8000,
      deliveryMethod: 'nova-poshta-branch',
      deliveryAddress: 'Київ, відділення 123',
      customerName: 'Оксана Левченко',
      customerPhone: '+380671234567',
      reservedUntil: new Date(Date.now() + 900_000),
      placedAt: new Date(),
      idempotencyKey: randomUUID(),
      ...over,
    });

  beforeAll(async () => {
    await appDataSource.initialize();
  });

  afterAll(async () => {
    await appDataSource.query('TRUNCATE orders."order" CASCADE');
    await appDataSource.query('TRUNCATE orders.order_number_seq');
    await appDataSource.destroy();
  });

  it('reads back what it saved, money and lines included', async () => {
    const order = place({ orderNumber: `AM-2026-${Date.now() % 10000}` });
    await repositories.forScope(appDataSource.manager).save(order);

    const found = await appDataSource.transaction((manager) =>
      repositories.forScope(manager).findById(order.id),
    );

    expect(found).not.toBeNull();
    expect(found?.toProps().totalUah).toBe(9206000);
    expect(found?.toProps().lines).toHaveLength(1);
    expect(found?.toProps().lines[0].specSnapshot).toEqual({ fineness: '585' });
  });

  it('finds an order by the key that placed it', async () => {
    const key = randomUUID();
    const order = place({
      idempotencyKey: key,
      orderNumber: `AM-2026-${(Date.now() + 1) % 10000}`,
    });
    const repository = repositories.forScope(appDataSource.manager);
    await repository.save(order);

    const found = await repository.findByIdempotencyKey(key);

    expect(found?.id).toBe(order.id);
  });

  it('writes one audit row per transition', async () => {
    const order = place({ orderNumber: `AM-2026-${(Date.now() + 2) % 10000}` });
    const repository = repositories.forScope(appDataSource.manager);
    await repository.save(order);

    order.cancel('reservation expired', 'sweep');
    await repository.save(order);

    const rows = await appDataSource.query<
      { to_status: string; actor: string }[]
    >('SELECT to_status, actor FROM orders.order_event WHERE order_id = $1', [
      order.id,
    ]);

    expect(rows).toEqual([{ to_status: 'cancelled', actor: 'sweep' }]);
  });

  it('persists an extended hold', async () => {
    const order = place({ orderNumber: `AM-2026-${(Date.now() + 3) % 10000}` });
    await repositories.forScope(appDataSource.manager).save(order);

    const extended = await appDataSource.transaction(async (manager) => {
      const repository = repositories.forScope(manager);
      const loaded = await repository.findById(order.id);
      const until = loaded!.extendHold(
        new Date(loaded!.toProps().reservedUntil.getTime() + 600_000),
      );
      await repository.save(loaded!);
      return until;
    });

    const reloaded = await appDataSource.transaction((manager) =>
      repositories.forScope(manager).findById(order.id),
    );
    expect(reloaded?.toProps().reservedUntil.toISOString()).toBe(
      extended.toISOString(),
    );
  });

  it('hands out order numbers that count up within a year', async () => {
    const repository = repositories.forScope(appDataSource.manager);

    const first = await repository.nextNumber(2031);
    const second = await repository.nextNumber(2031);

    expect(first).toBe('AM-2031-0001');
    expect(second).toBe('AM-2031-0002');
  });

  it('finds orders whose hold has run out', async () => {
    const order = place({ orderNumber: `AM-2026-${(Date.now() + 3) % 10000}` });
    const repository = repositories.forScope(appDataSource.manager);
    await repository.save(order);
    await appDataSource.query(
      `UPDATE orders."order" SET reserved_until = now() - interval '1 minute' WHERE id = $1`,
      [order.id],
    );

    const expired = await repository.findExpired(new Date(), 10);

    expect(expired).toContain(order.id);
  });
});
