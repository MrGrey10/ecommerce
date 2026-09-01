import appDataSource from '../src/database/data-source';

describe('orders schema', () => {
  const columns = async (schema: string, table: string): Promise<string[]> => {
    const rows = await appDataSource.query<{ column_name: string }[]>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = $2`,
      [schema, table],
    );

    return rows.map((row) => row.column_name).sort();
  };

  const indexes = async (schema: string, table: string): Promise<string[]> => {
    const rows = await appDataSource.query<{ indexname: string }[]>(
      `SELECT indexname FROM pg_indexes WHERE schemaname = $1 AND tablename = $2`,
      [schema, table],
    );

    return rows.map((row) => row.indexname).sort();
  };

  beforeAll(async () => {
    await appDataSource.initialize();
  });

  afterAll(async () => {
    await appDataSource.destroy();
  });

  it('holds an order, its money and the buyer', async () => {
    const found = await columns('orders', 'order');

    expect(found).toEqual(
      [
        'channel',
        'confirmation_token',
        'created_at',
        'currency',
        'customer_email',
        'customer_name',
        'customer_phone',
        'delivery_address',
        'delivery_method',
        'id',
        'idempotency_key',
        'order_number',
        'payment_provider',
        'payment_reference',
        'placed_at',
        'reserved_until',
        'shipping_uah',
        'status',
        'subtotal_uah',
        'total_uah',
        'updated_at',
      ].sort(),
    );
  });

  it('holds a line with the snapshot it was sold under', async () => {
    expect(await columns('orders', 'order_line')).toEqual(
      [
        'id',
        'line_total_uah',
        'order_id',
        'quantity',
        'sku',
        'spec_snapshot',
        'unit_price_uah',
      ].sort(),
    );
  });

  it('holds an audit row per transition', async () => {
    expect(await columns('orders', 'order_event')).toEqual(
      [
        'actor',
        'created_at',
        'from_status',
        'id',
        'order_id',
        'reason',
        'to_status',
      ].sort(),
    );
  });

  it('records who holds what stock', async () => {
    expect(await columns('inventory', 'reservation')).toEqual(
      ['created_at', 'id', 'order_id', 'quantity', 'sku'].sort(),
    );
  });

  it('refuses two orders with the same number', async () => {
    const names = await indexes('orders', 'order');

    expect(names).toContain('uq_order_number');
    expect(names).toContain('uq_order_confirmation_token');
    expect(names).toContain('uq_order_idempotency_key');
    expect(names).toContain('idx_order_sweep');
  });

  it('refuses a negative total', async () => {
    await expect(
      appDataSource.query(
        `INSERT INTO orders."order"
           (order_number, status, channel, currency, subtotal_uah, shipping_uah, total_uah,
            delivery_method, delivery_address, customer_name, customer_phone,
            idempotency_key, confirmation_token, reserved_until, placed_at)
         VALUES ('AM-2026-9999','pending','checkout','UAH',-1,0,-1,'ukrposhta','Київ','Оксана',
                 '+380671234567', gen_random_uuid(), gen_random_uuid(), now(), now())`,
      ),
    ).rejects.toThrow();
  });

  it('counts a year of orders from one', async () => {
    const rows = await appDataSource.query<{ next: number }[]>(
      `INSERT INTO orders.order_number_seq (year, last)
       VALUES (1999, 1)
       ON CONFLICT (year) DO UPDATE SET last = orders.order_number_seq.last + 1
       RETURNING last AS next`,
    );

    expect(rows[0].next).toBe(1);

    await appDataSource.query(
      'DELETE FROM orders.order_number_seq WHERE year = 1999',
    );
  });

  it('keeps a webhook inbox a repeat cannot slip past', async () => {
    expect(await columns('orders', 'processed_event')).toEqual(
      [
        'amount_uah',
        'event_id',
        'id',
        'order_id',
        'payload',
        'provider',
        'received_at',
        'status',
      ].sort(),
    );

    expect(await indexes('orders', 'processed_event')).toContain(
      'uq_processed_event',
    );
  });

  it('refuses the same provider event twice', async () => {
    const order = await appDataSource.query<{ id: string }[]>(
      `SELECT id FROM orders."order" LIMIT 1`,
    );
    const orderId = order[0]?.id ?? null;

    await appDataSource.query(
      `INSERT INTO orders.processed_event (provider, event_id, order_id, status, amount_uah, payload)
       VALUES ('liqpay', 'schema-probe:success', $1, 'success', 100, '{}'::jsonb)`,
      [orderId],
    );

    await expect(
      appDataSource.query(
        `INSERT INTO orders.processed_event (provider, event_id, order_id, status, amount_uah, payload)
         VALUES ('liqpay', 'schema-probe:success', $1, 'success', 100, '{}'::jsonb)`,
        [orderId],
      ),
    ).rejects.toThrow();

    await appDataSource.query(
      `DELETE FROM orders.processed_event WHERE event_id = 'schema-probe:success'`,
    );
  });
});
