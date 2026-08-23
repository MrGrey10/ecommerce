# Order Placement Implementation Plan (1 of 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A guest can turn a cart into a placed order that reserves stock, snapshots what was sold, and expires if it is never paid.

**Architecture:** A new `orders` core context with full DDD layers. `POST /orders` runs one Postgres transaction: reprice through `catalog`, lock the `sku` rows in sorted order and reserve stock through `inventory`, build the `Order` aggregate, save it, clear the cart, and write outbox rows. A scheduled job releases reservations that expire. Payment is plan 2 of 2; here an order reaches `pending` and stops.

**Tech Stack:** NestJS 11, TypeORM 0.3 migrations, PostgreSQL 16, `@nestjs/schedule`, Zod contracts in `@art-mento/shared-types`, Next.js 16 App Router, Zustand (already installed), jest + supertest for API e2e, vitest for web.

**Spec:** `docs/superpowers/specs/2026-08-23-order-placement-design.md`

## Global Constraints

- No comments in code, in any language or config file. The only exceptions are `#` section headers in `.env.example` and tool pragmas such as `// @ts-check`. Rationale goes in the commit message or `docs/*.md`.
- No AI attribution in commits or PR bodies: no `Co-Authored-By` for Claude or any tool, no "generated with" footer.
- Test first: write the failing test, run it, watch it fail, then implement.
- Run `pnpm --filter @art-mento/api exec tsc --noEmit` and `pnpm --filter @art-mento/web type-check` after every edit batch. Jest and vitest strip types; `tsc` does not.
- Migrations only. `synchronize` stays off everywhere, local included.
- Money is integer kopiyky. No floats anywhere near a price. Currency is `UAH`.
- A context is entered only through its `public-api.ts`. ESLint `no-restricted-imports` enforces it for `src/contexts/**`, and `src/system/**` may not import from `**/contexts/**`.
- In `apps/web`, a feature may not import another feature, and `src/shared/**` may not import `@/features/**` or `@/app/**`. Routes and layouts may import features.
- Every user-facing string needs a key in both `messages/uk.json` and `messages/en.json`; `src/i18n/messages.spec.ts` fails otherwise.
- Web tests: `.spec.ts` runs under node, `.spec.tsx` under jsdom. Vitest, never jest. `packages/shared-types` runs jest.
- Reservations expire fifteen minutes after placement. Order numbers are `AM-YYYY-NNNN`.
- Personal data — name, phone, address — lives only in the `orders` schema.
- The web app runs on a port you pass explicitly; `.env` sets `PORT=4000` for the API and `next start` obeys it. Ports 3000 and 4000 belong to another project on this machine; use 3200 and 4200.

---

## File Structure

**Create — `packages/shared-types/src/orders/`**
- `orders.ts` — `orderStatusSchema`, `deliveryMethodSchema`, `DELIVERY_METHODS`, `placeOrderInputSchema`, `OrderStatus`, `DeliveryMethod`, `OrderLineView`, `OrderView`, `PlacedOrder`, `ORDER_RESERVATION_MINUTES`

**Create — `apps/api/src/migrations/`**
- `1756000000000-CreateOrders.ts` — the `orders` schema, `inventory.reservation`, `orders.order_number_seq`

**Create — `apps/api/src/contexts/orders/`**
- `domain/value-objects/money.vo.ts`, `order-number.vo.ts`, `phone.vo.ts`
- `domain/entities/order.aggregate.ts`
- `domain/events/order-placed.event.ts`
- `domain/errors/price-changed.error.ts`, `invalid-transition.error.ts`, `empty-cart.error.ts`, `order-not-found.error.ts`
- `domain/repositories/order.repository.ts`
- `infrastructure/db/order.entity.ts`, `order-line.entity.ts`, `order-event.entity.ts`, `order.repository.ts`, `mappers/order.mapper.ts`
- `application/commands/place-order.handler.ts`
- `application/queries/get-order-by-token.query.ts`
- `application/jobs/release-expired-reservations.job.ts`
- `api/orders.controller.ts`
- `orders.module.ts`, `public-api.ts`

**Create — `apps/web/src/`**
- `shared/api/orders.ts`
- `app/api/orders/route.ts`, `app/api/orders/[token]/route.ts`
- `features/checkout/model/store.ts`
- `features/checkout/ui/checkout-form.tsx`, `delivery-picker.tsx`, `order-summary.tsx`, `order-confirmation.tsx`
- `app/[locale]/(checkout)/checkout/page.tsx`, `app/[locale]/(checkout)/order/[token]/page.tsx`

**Modify**
- `apps/api/src/contexts/inventory/public-api.ts` — `reserve`, `release`, `commit`
- `apps/api/src/contexts/content/public-api.ts` — `findSnapshotLines`
- `apps/api/src/contexts/catalog/public-api.ts` — `snapshotLines`
- `apps/api/src/app.module.ts` — import `OrdersModule`
- `packages/shared-types/src/index.ts` — export the orders contracts
- `apps/web/eslint.config.mjs` — add `checkout` to `FEATURES`
- `apps/web/messages/{uk,en}.json` — a `checkout` namespace
- `docs/backend-architecture.md`, `docs/system-design.md`

---

## Task 1: Order contracts

**Files:**
- Create: `packages/shared-types/src/orders/orders.ts`
- Test: `packages/shared-types/src/orders/orders.spec.ts`
- Modify: `packages/shared-types/src/index.ts`

**Interfaces:**
- Consumes: `skuSchema` from `src/content/product.ts`, `LocalizedString` from `src/index.ts`
- Produces: `DELIVERY_METHODS`, `deliveryMethodSchema`, `orderStatusSchema`, `placeOrderInputSchema`, `ORDER_RESERVATION_MINUTES = 15`, types `OrderStatus`, `DeliveryMethod`, `PlaceOrderInput`, `OrderLineView`, `OrderView`, `PlacedOrder`

- [x] **Step 1: Write the failing test**

`packages/shared-types/src/orders/orders.spec.ts`:

```ts
import {
  DELIVERY_METHODS,
  ORDER_RESERVATION_MINUTES,
  deliveryMethodSchema,
  orderStatusSchema,
  placeOrderInputSchema,
} from './orders';

const input = (over: Record<string, unknown> = {}) => ({
  customerName: 'Оксана Левченко',
  customerPhone: '+380671234567',
  deliveryMethod: 'nova-poshta-branch',
  deliveryAddress: 'Київ, відділення 123',
  expectedTotalUah: 4679000,
  idempotencyKey: '3f1a6c1e-6f9a-4a1e-9a0a-2b8f9c7d1e21',
  ...over,
});

describe('placeOrderInputSchema', () => {
  it('accepts what the checkout form collects', () => {
    expect(placeOrderInputSchema.parse(input())).toEqual(input());
  });

  it('refuses a missing phone, because an operator has to be able to call back', () => {
    expect(placeOrderInputSchema.safeParse(input({ customerPhone: '' })).success).toBe(false);
  });

  it('refuses a phone that is not a Ukrainian mobile number', () => {
    expect(placeOrderInputSchema.safeParse(input({ customerPhone: '0671234567' })).success).toBe(
      false,
    );
  });

  it('accepts an absent email but refuses a malformed one', () => {
    expect(placeOrderInputSchema.safeParse(input({ customerEmail: undefined })).success).toBe(true);
    expect(placeOrderInputSchema.safeParse(input({ customerEmail: 'not-an-email' })).success).toBe(
      false,
    );
  });

  it('refuses a delivery method it does not price', () => {
    expect(placeOrderInputSchema.safeParse(input({ deliveryMethod: 'drone' })).success).toBe(false);
  });

  it('refuses a fractional expected total, because money is kopiyky', () => {
    expect(placeOrderInputSchema.safeParse(input({ expectedTotalUah: 4679000.5 })).success).toBe(
      false,
    );
  });

  it('refuses an idempotency key that is not a uuid', () => {
    expect(placeOrderInputSchema.safeParse(input({ idempotencyKey: 'abc' })).success).toBe(false);
  });

  it('prices every delivery method in whole kopiyky', () => {
    const methods = Object.values(DELIVERY_METHODS);

    expect(methods.length).toBeGreaterThan(0);
    methods.forEach((method) => expect(Number.isInteger(method.priceUah)).toBe(true));
  });

  it('knows the statuses an order can hold', () => {
    expect(orderStatusSchema.safeParse('pending').success).toBe(true);
    expect(orderStatusSchema.safeParse('paid').success).toBe(true);
    expect(orderStatusSchema.safeParse('abandoned').success).toBe(false);
  });

  it('holds a reservation for fifteen minutes', () => {
    expect(ORDER_RESERVATION_MINUTES).toBe(15);
  });

  it('names each delivery method in both locales', () => {
    Object.keys(DELIVERY_METHODS).forEach((key) => {
      expect(deliveryMethodSchema.safeParse(key).success).toBe(true);
    });
  });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @art-mento/shared-types test`
Expected: FAIL, `Cannot find module './orders'`.

- [x] **Step 3: Write the implementation**

`packages/shared-types/src/orders/orders.ts`:

```ts
import { z } from 'zod';
import { skuSchema } from '../content/product';
import type { LocalizedString } from '../index';

export const ORDER_RESERVATION_MINUTES = 15;

export const DELIVERY_METHODS = {
  'nova-poshta-branch': { priceUah: 8000 },
  'nova-poshta-courier': { priceUah: 12000 },
  ukrposhta: { priceUah: 5500 },
} as const;

export const deliveryMethodSchema = z.enum(
  Object.keys(DELIVERY_METHODS) as [keyof typeof DELIVERY_METHODS],
);

export const orderStatusSchema = z.enum([
  'pending',
  'paid',
  'in_production',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
]);

export const ukrainianPhoneSchema = z
  .string()
  .trim()
  .regex(/^\+380\d{9}$/, 'phone must be a Ukrainian mobile number like +380671234567');

export const placeOrderInputSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerPhone: ukrainianPhoneSchema,
  customerEmail: z.string().trim().email().optional(),
  deliveryMethod: deliveryMethodSchema,
  deliveryAddress: z.string().trim().min(4).max(300),
  expectedTotalUah: z.number().int().nonnegative(),
  idempotencyKey: z.string().uuid(),
});

export type OrderStatus = z.infer<typeof orderStatusSchema>;
export type DeliveryMethod = z.infer<typeof deliveryMethodSchema>;
export type PlaceOrderInput = z.infer<typeof placeOrderInputSchema>;

export interface OrderLineView {
  sku: string;
  slug: string;
  name: LocalizedString;
  metalColor: 'white' | 'yellow' | 'red';
  size?: string | null;
  quantity: number;
  unitPriceUah: number;
  lineTotalUah: number;
}

export interface OrderView {
  orderNumber: string;
  status: OrderStatus;
  lines: OrderLineView[];
  subtotalUah: number;
  shippingUah: number;
  totalUah: number;
  currency: 'UAH';
  delivery: { method: DeliveryMethod; address: string };
  customer: { name: string; phone: string; email?: string | null };
  placedAt: string;
}

export interface PlacedOrder {
  order: OrderView;
  confirmationToken: string;
}

export interface PriceChangedLine {
  sku: string;
  wasUah: number;
  nowUah: number;
}

export const orderLineInputSchema = z.object({
  sku: skuSchema,
  quantity: z.number().int().min(1),
});
```

Add to `packages/shared-types/src/index.ts`, after the cart export:

```ts
export * from './orders/orders';
```

- [x] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @art-mento/shared-types test`
Expected: PASS. Then `pnpm --filter @art-mento/shared-types build`, so both apps see the new types.

- [x] **Step 5: Commit**

```bash
git add packages/shared-types
git commit -m "feat: add order placement contracts"
```

---

## Task 2: The orders schema

**Files:**
- Create: `apps/api/src/migrations/1756000000000-CreateOrders.ts`
- Test: `apps/api/test/orders-schema.e2e-spec.ts`

**Interfaces:**
- Produces: tables `orders.order`, `orders.order_line`, `orders.order_event`, `orders.order_number_seq`, `inventory.reservation`

`payment_provider` and `payment_reference` are nullable here and stay unwritten until plan 2, so the order table does not change shape when the rail arrives. `orders.processed_event` belongs to plan 2, which is the only thing that reads it.

- [x] **Step 1: Write the failing test**

`apps/api/test/orders-schema.e2e-spec.ts`:

```ts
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
      ['id', 'line_total_uah', 'order_id', 'quantity', 'sku', 'spec_snapshot', 'unit_price_uah'].sort(),
    );
  });

  it('holds an audit row per transition', async () => {
    expect(await columns('orders', 'order_event')).toEqual(
      ['actor', 'created_at', 'from_status', 'id', 'order_id', 'reason', 'to_status'].sort(),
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

    await appDataSource.query('DELETE FROM orders.order_number_seq WHERE year = 1999');
  });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @art-mento/api test:e2e -- orders-schema`
Expected: FAIL, `relation "orders.order" does not exist`.

- [x] **Step 3: Write the migration**

`apps/api/src/migrations/1756000000000-CreateOrders.ts`:

```ts
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateOrders1756000000000 implements MigrationInterface {
  name = 'CreateOrders1756000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS "orders"`);

    await queryRunner.query(`
      CREATE TABLE "orders"."order_number_seq" (
        "year" int PRIMARY KEY,
        "last" int NOT NULL
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "orders"."order" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "order_number" varchar(16) NOT NULL,
        "status" varchar(16) NOT NULL,
        "channel" varchar(16) NOT NULL,
        "currency" varchar(3) NOT NULL,
        "subtotal_uah" int NOT NULL,
        "shipping_uah" int NOT NULL,
        "total_uah" int NOT NULL,
        "delivery_method" varchar(32) NOT NULL,
        "delivery_address" varchar(300) NOT NULL,
        "customer_name" varchar(120) NOT NULL,
        "customer_phone" varchar(20) NOT NULL,
        "customer_email" varchar(200),
        "idempotency_key" uuid NOT NULL,
        "confirmation_token" uuid NOT NULL,
        "payment_provider" varchar(16),
        "payment_reference" varchar(64),
        "reserved_until" TIMESTAMP WITH TIME ZONE NOT NULL,
        "placed_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "chk_order_money_non_negative" CHECK (
          "subtotal_uah" >= 0 AND "shipping_uah" >= 0 AND "total_uah" >= 0
        ),
        CONSTRAINT "chk_order_total_is_sum" CHECK ("total_uah" = "subtotal_uah" + "shipping_uah")
      )
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_order_number" ON "orders"."order" ("order_number")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_order_confirmation_token" ON "orders"."order" ("confirmation_token")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_order_idempotency_key" ON "orders"."order" ("idempotency_key")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_order_sweep" ON "orders"."order" ("status", "reserved_until")`,
    );

    await queryRunner.query(`
      CREATE TABLE "orders"."order_line" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "order_id" uuid NOT NULL REFERENCES "orders"."order" ("id") ON DELETE CASCADE,
        "sku" varchar(32) NOT NULL,
        "quantity" int NOT NULL,
        "unit_price_uah" int NOT NULL,
        "line_total_uah" int NOT NULL,
        "spec_snapshot" jsonb NOT NULL,
        CONSTRAINT "chk_order_line_quantity" CHECK ("quantity" >= 1),
        CONSTRAINT "chk_order_line_money" CHECK (
          "unit_price_uah" >= 0 AND "line_total_uah" = "unit_price_uah" * "quantity"
        )
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "idx_order_line_order" ON "orders"."order_line" ("order_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "orders"."order_event" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "order_id" uuid NOT NULL REFERENCES "orders"."order" ("id") ON DELETE CASCADE,
        "from_status" varchar(16),
        "to_status" varchar(16) NOT NULL,
        "actor" varchar(32) NOT NULL,
        "reason" varchar(200),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "idx_order_event_order" ON "orders"."order_event" ("order_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "inventory"."reservation" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "order_id" uuid NOT NULL,
        "sku" varchar(32) NOT NULL REFERENCES "inventory"."stock_item" ("sku"),
        "quantity" int NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "chk_reservation_quantity" CHECK ("quantity" >= 1)
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "idx_reservation_order" ON "inventory"."reservation" ("order_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_reservation_order_sku" ON "inventory"."reservation" ("order_id", "sku")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "inventory"."reservation"`);
    await queryRunner.query(`DROP TABLE "orders"."order_event"`);
    await queryRunner.query(`DROP TABLE "orders"."order_line"`);
    await queryRunner.query(`DROP TABLE "orders"."order"`);
    await queryRunner.query(`DROP TABLE "orders"."order_number_seq"`);
    await queryRunner.query(`DROP SCHEMA "orders"`);
  }
}
```

`uq_reservation_order_sku` is the "one active reservation per line" uniqueness `docs/backend-architecture.md` names.

- [x] **Step 4: Run the migration and the test**

Run:
```bash
pnpm --filter @art-mento/api migration:run
pnpm --filter @art-mento/api test:e2e -- orders-schema
```
Expected: PASS, 7 tests. `test:e2e` migrates `artmento_test` itself; `migration:run` is for the dev database you will use by hand in Task 12.

- [x] **Step 5: Commit**

```bash
git add apps/api/src/migrations apps/api/test/orders-schema.e2e-spec.ts
git commit -m "feat: add the orders schema"
```

---

## Task 3: Reserving stock

**Files:**
- Modify: `apps/api/src/contexts/inventory/public-api.ts`
- Test: `apps/api/test/inventory-reservation.e2e-spec.ts`

**Interfaces:**
- Produces, on `InventoryPublicApi`:

```ts
export interface ReservationLine {
  sku: string;
  quantity: number;
}

reserve(orderId: string, lines: ReservationLine[]): Promise<void>
release(orderId: string): Promise<void>
commit(orderId: string): Promise<void>
```

`reserve` throws `StockInsufficientError` when a line cannot be held. A made-to-order sku is skipped rather than reserved: it has no stock, and `inventory.stock_item` carries `CHECK (reserved_count <= stock_count)`, so reserving one would be refused by the database anyway.

- [x] **Step 1: Write the failing test**

`apps/api/test/inventory-reservation.e2e-spec.ts`:

```ts
import { randomUUID } from 'node:crypto';
import appDataSource from '../src/database/data-source';
import { InventoryPublicApi } from '../src/contexts/inventory/public-api';
import { StockInsufficientError } from '../src/contexts/inventory/stock-insufficient.error';

describe('InventoryPublicApi reservations', () => {
  let inventory: InventoryPublicApi;

  const sku = () => `AM-${randomUUID().slice(0, 8).toUpperCase()}`;

  const stockItem = async (count: number, isMadeToOrder = false): Promise<string> => {
    const created = sku();
    await appDataSource.query(
      `INSERT INTO inventory.stock_item (sku, stock_count, reserved_count, is_made_to_order)
       VALUES ($1, $2, 0, $3)`,
      [created, count, isMadeToOrder],
    );

    return created;
  };

  const counts = async (target: string): Promise<{ stock: number; reserved: number }> => {
    const rows = await appDataSource.query<{ stock_count: number; reserved_count: number }[]>(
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
```

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @art-mento/api test:e2e -- inventory-reservation`
Expected: FAIL, `inventory.reserve is not a function`.

- [x] **Step 3: Write the error**

`apps/api/src/contexts/inventory/stock-insufficient.error.ts`:

```ts
import { DomainError } from '../../system/errors/domain.error';

export class StockInsufficientError extends DomainError {
  readonly code = 'STOCK_INSUFFICIENT';

  constructor(sku: string, wanted: number, available: number) {
    super(`${sku} has ${available} left, ${wanted} wanted`, { sku, wanted, available });
  }
}
```

- [x] **Step 4: Write the implementation**

Add to `apps/api/src/contexts/inventory/public-api.ts`:

```ts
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
```

and the methods, inside the class:

```ts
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
        throw new StockInsufficientError(line.sku, line.quantity, Math.max(available, 0));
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

    await this.manager.query('DELETE FROM inventory.reservation WHERE order_id = $1', [orderId]);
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

    await this.manager.query('DELETE FROM inventory.reservation WHERE order_id = $1', [orderId]);
  }
```

Import `StockInsufficientError` at the top of the file.

The `FOR UPDATE` with `ORDER BY sku` is what stops two concurrent placements from deadlocking: both take the same rows in the same order.

- [x] **Step 5: Run test to verify it passes**

Run: `pnpm --filter @art-mento/api test:e2e -- inventory-reservation`
Expected: PASS, 7 tests. Then `pnpm --filter @art-mento/api exec tsc --noEmit` and `pnpm --filter @art-mento/api lint`.

- [x] **Step 6: Commit**

```bash
git add apps/api/src/contexts/inventory apps/api/test/inventory-reservation.e2e-spec.ts
git commit -m "feat: let inventory hold stock for an order"
```

---

## Task 4: The snapshot a sale needs

**Files:**
- Modify: `apps/api/src/contexts/content/public-api.ts`
- Test: `apps/api/test/content-snapshot.e2e-spec.ts`

**Interfaces:**
- Produces: `ContentPublicApi.findSnapshotLines(skus: string[]): Promise<SnapshotLine[]>` where

```ts
export interface SnapshotStone {
  kind: string;
  color: string | null;
  caratTotal: number | null;
  count: number | null;
  cut: string | null;
  origin: string | null;
  certificate: unknown | null;
}

export interface SnapshotLine {
  sku: string;
  slug: string;
  name: LocalizedString;
  metal: string;
  metalColor: 'white' | 'yellow' | 'red';
  size: string | null;
  fineness: string;
  hasAssayMark: boolean;
  weightGrams: number | null;
  priceUah: number;
  stones: SnapshotStone[];
}
```

`CartCatalogLine` cannot serve here: it carries the card image and no проба, weight, assay mark or stones. ПКМУ №460 requires those on a sale document.

- [x] **Step 1: Write the failing test**

`apps/api/test/content-snapshot.e2e-spec.ts`:

```ts
import appDataSource from '../src/database/data-source';
import { ContentPublicApi } from '../src/contexts/content/public-api';
import { createContentFixtures, type ContentFixtures } from './published-product.fixture';

describe('ContentPublicApi.findSnapshotLines', () => {
  let content: ContentPublicApi;
  let fixtures: ContentFixtures;

  beforeAll(async () => {
    await appDataSource.initialize();
    content = new ContentPublicApi(appDataSource);
    fixtures = createContentFixtures(appDataSource);
  });

  afterAll(async () => {
    await fixtures.teardown();
    await appDataSource.destroy();
  });

  it('answers nothing for no skus', async () => {
    expect(await content.findSnapshotLines([])).toEqual([]);
  });

  it('carries what a sale document must record', async () => {
    const product = await fixtures.publishedProduct();

    const [line] = await content.findSnapshotLines([product.sku]);

    expect(line.sku).toBe(product.sku);
    expect(line.fineness).toBe('585');
    expect(line.hasAssayMark).toBe(true);
    expect(line.metal).toBe('gold');
    expect(line.metalColor).toBe(product.metalColor);
    expect(line.size).toBe(product.size);
    expect(Number.isInteger(line.priceUah)).toBe(true);
    expect(Array.isArray(line.stones)).toBe(true);
  });

  it('never answers for a draft, because a draft is not sellable', async () => {
    const draft = await fixtures.draftProduct();

    expect(await content.findSnapshotLines([draft.sku])).toEqual([]);
  });

  it('skips a sku it does not know', async () => {
    expect(await content.findSnapshotLines(['AM-NOT-A-SKU'])).toEqual([]);
  });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @art-mento/api test:e2e -- content-snapshot`
Expected: FAIL, `content.findSnapshotLines is not a function`.

- [x] **Step 3: Write the implementation**

Add to `apps/api/src/contexts/content/public-api.ts`:

```ts
interface SnapshotRow {
  sku: string;
  slug: string;
  name: LocalizedString;
  metal: string;
  metal_color: 'white' | 'yellow' | 'red';
  size: string | null;
  fineness: string;
  has_assay_mark: boolean;
  weight_grams: string | null;
  price_uah: number;
  stones: SnapshotStone[] | null;
}
```

and the method, inside the class:

```ts
  async findSnapshotLines(skus: string[]): Promise<SnapshotLine[]> {
    if (skus.length === 0) {
      return [];
    }

    const rows = await this.dataSource.query<SnapshotRow[]>(
      `SELECT v.sku, p.slug, p.name, p.metal, v.metal_color, v.size, p.fineness,
              p.has_assay_mark, v.weight_grams, v.price_uah,
              (
                SELECT jsonb_agg(jsonb_build_object(
                  'kind', s.kind, 'color', s.color, 'caratTotal', s.carat_total,
                  'count', s.count, 'cut', s.cut, 'origin', s.origin,
                  'certificate', s.certificate
                ) ORDER BY s.order)
                FROM content.product_stone s
                WHERE s.product_id = p.id
              ) AS stones
       FROM content.product_variant v
       JOIN content.product p ON p.id = v.product_id
       WHERE v.sku = ANY($1) AND p.status = 'published'`,
      [skus],
    );

    return rows.map((row) => ({
      sku: row.sku,
      slug: row.slug,
      name: row.name,
      metal: row.metal,
      metalColor: row.metal_color,
      size: row.size,
      fineness: row.fineness,
      hasAssayMark: row.has_assay_mark,
      weightGrams: row.weight_grams === null ? null : Number(row.weight_grams),
      priceUah: Number(row.price_uah),
      stones: (row.stones ?? []).map((stone) => ({
        ...stone,
        caratTotal: stone.caratTotal === null ? null : Number(stone.caratTotal),
      })),
    }));
  }
```

- [x] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @art-mento/api test:e2e -- content-snapshot`
Expected: PASS, 4 tests. Then `pnpm --filter @art-mento/api exec tsc --noEmit`.

- [x] **Step 5: Commit**

```bash
git add apps/api/src/contexts/content/public-api.ts apps/api/test/content-snapshot.e2e-spec.ts
git commit -m "feat: let the content facade answer a sale snapshot"
```

---

## Task 5: The catalog answers what an order needs

**Files:**
- Modify: `apps/api/src/contexts/catalog/public-api.ts`
- Test: `apps/api/test/catalog-snapshot.e2e-spec.ts`

**Interfaces:**
- Consumes: `ContentPublicApi.findSnapshotLines`, `InventoryPublicApi.getAvailability`
- Produces: `CatalogPublicApi.snapshotLines(skus: string[]): Promise<SnapshotPricedLine[]>` where `SnapshotPricedLine` is `SnapshotLine & { available: number; isMadeToOrder: boolean }`

- [x] **Step 1: Write the failing test**

`apps/api/test/catalog-snapshot.e2e-spec.ts`:

```ts
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { CatalogPublicApi } from '../src/contexts/catalog/public-api';
import appDataSource from '../src/database/data-source';
import { createContentFixtures, type ContentFixtures } from './published-product.fixture';

describe('CatalogPublicApi.snapshotLines', () => {
  let catalog: CatalogPublicApi;
  let fixtures: ContentFixtures;

  beforeAll(async () => {
    await appDataSource.initialize();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    catalog = moduleRef.get(CatalogPublicApi);
    fixtures = createContentFixtures(appDataSource);
  });

  afterAll(async () => {
    await fixtures.teardown();
    await appDataSource.destroy();
  });

  it('answers nothing for no skus', async () => {
    expect(await catalog.snapshotLines([])).toEqual([]);
  });

  it('joins the sale snapshot to what is on the shelf', async () => {
    const product = await fixtures.publishedProduct();
    await appDataSource.query(
      'UPDATE inventory.stock_item SET stock_count = 4 WHERE sku = $1',
      [product.sku],
    );

    const [line] = await catalog.snapshotLines([product.sku]);

    expect(line.sku).toBe(product.sku);
    expect(line.fineness).toBe('585');
    expect(line.available).toBe(4);
    expect(line.isMadeToOrder).toBe(false);
  });

  it('answers nothing for a draft sku', async () => {
    const draft = await fixtures.draftProduct();

    expect(await catalog.snapshotLines([draft.sku])).toEqual([]);
  });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @art-mento/api test:e2e -- catalog-snapshot`
Expected: FAIL, `catalog.snapshotLines is not a function`.

- [x] **Step 3: Write the implementation**

Add to `apps/api/src/contexts/catalog/public-api.ts`:

```ts
export interface SnapshotPricedLine extends SnapshotLine {
  available: number;
  isMadeToOrder: boolean;
}
```

and the method, inside the class:

```ts
  async snapshotLines(skus: string[]): Promise<SnapshotPricedLine[]> {
    if (skus.length === 0) {
      return [];
    }

    const lines = await this.content.findSnapshotLines(skus);

    if (lines.length === 0) {
      return [];
    }

    const stock = await this.inventory.getAvailability(lines.map((line) => line.sku));

    return lines.map((line) => {
      const item = stock.find((entry) => entry.sku === line.sku);

      return {
        ...line,
        available: item?.available ?? 0,
        isMadeToOrder: item?.isMadeToOrder ?? false,
      };
    });
  }
```

Import `type SnapshotLine` from `../content/public-api` alongside the existing `CartCatalogLine` import.

- [x] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @art-mento/api test:e2e -- catalog-snapshot`
Expected: PASS, 3 tests. Then `pnpm --filter @art-mento/api exec tsc --noEmit` and `pnpm --filter @art-mento/api lint`.

- [x] **Step 5: Commit**

```bash
git add apps/api/src/contexts/catalog/public-api.ts apps/api/test/catalog-snapshot.e2e-spec.ts
git commit -m "feat: give the catalog facade a sale snapshot"
```

---

## Task 6: The order aggregate

**Files:**
- Create: `apps/api/src/contexts/orders/domain/value-objects/money.vo.ts`, `order-number.vo.ts`, `phone.vo.ts`
- Create: `apps/api/src/contexts/orders/domain/entities/order.aggregate.ts`
- Create: `apps/api/src/contexts/orders/domain/events/order-placed.event.ts`
- Create: `apps/api/src/contexts/orders/domain/errors/invalid-transition.error.ts`
- Test: `apps/api/src/contexts/orders/domain/entities/order.aggregate.spec.ts`, `apps/api/src/contexts/orders/domain/value-objects/order-number.vo.spec.ts`

**Interfaces:**
- Consumes: `AggregateRoot` and `DomainEvent` from `src/system/ddd/aggregate-root`, `newUuid` from `src/system/ddd/uuid`, `OrderStatus` and `DeliveryMethod` from `@art-mento/shared-types`
- Produces:

```ts
OrderNumber.forYear(year: number, sequence: number): OrderNumber   // AM-2026-0001
Money.kopiyky(value: number): Money                                 // integer, non-negative
Money.prototype.times(quantity: number): Money
Money.prototype.plus(other: Money): Money

Order.place(props: PlaceOrderProps): Order
Order.restore(props: RestoreOrderProps): Order
order.pay(reference: string, provider: string): void
order.cancel(reason: string, actor: string): void
order.toProps(): OrderProps
order.transitions: OrderTransition[]
```

- [x] **Step 1: Write the failing value-object test**

`apps/api/src/contexts/orders/domain/value-objects/order-number.vo.spec.ts`:

```ts
import { Money } from './money.vo';
import { OrderNumber } from './order-number.vo';

describe('OrderNumber', () => {
  it('pads the sequence to four digits', () => {
    expect(OrderNumber.forYear(2026, 1).value).toBe('AM-2026-0001');
    expect(OrderNumber.forYear(2026, 42).value).toBe('AM-2026-0042');
  });

  it('does not truncate a shop that outgrows four digits', () => {
    expect(OrderNumber.forYear(2026, 12345).value).toBe('AM-2026-12345');
  });

  it('refuses a sequence below one', () => {
    expect(() => OrderNumber.forYear(2026, 0)).toThrow();
  });
});

describe('Money', () => {
  it('holds integer kopiyky', () => {
    expect(Money.kopiyky(4599000).value).toBe(4599000);
  });

  it('refuses a fraction of a kopiyka', () => {
    expect(() => Money.kopiyky(1.5)).toThrow();
  });

  it('refuses a negative amount', () => {
    expect(() => Money.kopiyky(-1)).toThrow();
  });

  it('multiplies and adds without floats', () => {
    expect(Money.kopiyky(4599000).times(3).value).toBe(13797000);
    expect(Money.kopiyky(4599000).plus(Money.kopiyky(8000)).value).toBe(4607000);
  });
});
```

- [x] **Step 2: Run it and watch it fail**

Run: `pnpm --filter @art-mento/api exec jest src/contexts/orders/domain/value-objects`
Expected: FAIL, cannot find `./money.vo`.

- [x] **Step 3: Write the value objects**

`apps/api/src/contexts/orders/domain/value-objects/money.vo.ts`:

```ts
export class Money {
  private constructor(readonly value: number) {}

  static kopiyky(value: number): Money {
    if (!Number.isInteger(value)) {
      throw new Error(`money must be integer kopiyky, got ${value}`);
    }

    if (value < 0) {
      throw new Error(`money must not be negative, got ${value}`);
    }

    return new Money(value);
  }

  times(quantity: number): Money {
    return Money.kopiyky(this.value * quantity);
  }

  plus(other: Money): Money {
    return Money.kopiyky(this.value + other.value);
  }
}
```

`apps/api/src/contexts/orders/domain/value-objects/order-number.vo.ts`:

```ts
export class OrderNumber {
  private constructor(readonly value: string) {}

  static forYear(year: number, sequence: number): OrderNumber {
    if (!Number.isInteger(sequence) || sequence < 1) {
      throw new Error(`order sequence must be a positive integer, got ${sequence}`);
    }

    return new OrderNumber(`AM-${year}-${String(sequence).padStart(4, '0')}`);
  }

  static restore(value: string): OrderNumber {
    return new OrderNumber(value);
  }
}
```

`apps/api/src/contexts/orders/domain/value-objects/phone.vo.ts`:

```ts
import { ukrainianPhoneSchema } from '@art-mento/shared-types';

export class Phone {
  private constructor(readonly value: string) {}

  static of(value: string): Phone {
    return new Phone(ukrainianPhoneSchema.parse(value));
  }
}
```

- [x] **Step 4: Write the failing aggregate test**

`apps/api/src/contexts/orders/domain/entities/order.aggregate.spec.ts`:

```ts
import { Order } from './order.aggregate';
import { InvalidTransitionError } from '../errors/invalid-transition.error';

const line = (over: Partial<{ sku: string; quantity: number; unitPriceUah: number }> = {}) => ({
  sku: 'AM-RING-W-16',
  quantity: 2,
  unitPriceUah: 4599000,
  specSnapshot: { fineness: '585' },
  ...over,
});

const place = () =>
  Order.place({
    orderNumber: 'AM-2026-0001',
    channel: 'checkout',
    lines: [line()],
    shippingUah: 8000,
    deliveryMethod: 'nova-poshta-branch',
    deliveryAddress: 'Київ, відділення 123',
    customerName: 'Оксана Левченко',
    customerPhone: '+380671234567',
    reservedUntil: new Date('2026-08-23T10:15:00.000Z'),
    placedAt: new Date('2026-08-23T10:00:00.000Z'),
    idempotencyKey: '3f1a6c1e-6f9a-4a1e-9a0a-2b8f9c7d1e21',
  });

describe('Order', () => {
  it('starts pending and totals its lines plus shipping', () => {
    const order = place();
    const props = order.toProps();

    expect(props.status).toBe('pending');
    expect(props.subtotalUah).toBe(9198000);
    expect(props.shippingUah).toBe(8000);
    expect(props.totalUah).toBe(9206000);
  });

  it('raises order.placed once, carrying the number and the skus', () => {
    const events = place().pullEvents();

    expect(events).toHaveLength(1);
    expect(events[0].name).toBe('order.placed');
    expect(events[0].payload).toMatchObject({
      orderNumber: 'AM-2026-0001',
      skus: ['AM-RING-W-16'],
    });
  });

  it('refuses an order with no lines, because there is nothing to sell', () => {
    expect(() => Order.place({ ...place().toProps(), lines: [] } as never)).toThrow();
  });

  it('records a transition when it is paid', () => {
    const order = place();

    order.pay('liqpay-123', 'liqpay');

    expect(order.toProps().status).toBe('paid');
    expect(order.transitions).toEqual([
      { from: 'pending', to: 'paid', actor: 'liqpay', reason: null },
    ]);
  });

  it('refuses to be paid twice', () => {
    const order = place();
    order.pay('liqpay-123', 'liqpay');

    expect(() => order.pay('liqpay-123', 'liqpay')).toThrow(InvalidTransitionError);
  });

  it('cancels a pending order with a reason', () => {
    const order = place();

    order.cancel('reservation expired', 'sweep');

    expect(order.toProps().status).toBe('cancelled');
    expect(order.transitions).toEqual([
      { from: 'pending', to: 'cancelled', actor: 'sweep', reason: 'reservation expired' },
    ]);
  });

  it('refuses to pay an order the sweep already cancelled', () => {
    const order = place();
    order.cancel('reservation expired', 'sweep');

    expect(() => order.pay('liqpay-123', 'liqpay')).toThrow(InvalidTransitionError);
  });

  it('keeps the payment reference it was paid with', () => {
    const order = place();

    order.pay('liqpay-123', 'liqpay');

    expect(order.toProps().paymentReference).toBe('liqpay-123');
    expect(order.toProps().paymentProvider).toBe('liqpay');
  });
});
```

- [x] **Step 5: Run it and watch it fail**

Run: `pnpm --filter @art-mento/api exec jest src/contexts/orders/domain/entities`
Expected: FAIL, cannot find `./order.aggregate`.

- [x] **Step 6: Write the aggregate, its event and its error**

`apps/api/src/contexts/orders/domain/errors/invalid-transition.error.ts`:

```ts
import { DomainError } from '../../../../system/errors/domain.error';

export class InvalidTransitionError extends DomainError {
  readonly code = 'CONFLICT';

  constructor(from: string, to: string) {
    super(`an order cannot move from ${from} to ${to}`, { from, to });
  }
}
```

`apps/api/src/contexts/orders/domain/events/order-placed.event.ts`:

```ts
import { z } from 'zod';
import type { DomainEvent } from '../../../../system/ddd/aggregate-root';
import { newUuid } from '../../../../system/ddd/uuid';

export const orderPlacedPayloadSchema = z.object({
  orderId: z.string().uuid(),
  orderNumber: z.string(),
  totalUah: z.number().int(),
  skus: z.array(z.string()),
});

export type OrderPlacedPayload = z.infer<typeof orderPlacedPayloadSchema>;

export class OrderPlacedEvent implements DomainEvent<OrderPlacedPayload> {
  readonly id = newUuid();
  readonly name = 'order.placed';
  readonly occurredAt = new Date();
  readonly payload: OrderPlacedPayload;

  constructor(payload: OrderPlacedPayload) {
    this.payload = orderPlacedPayloadSchema.parse(payload);
  }
}
```

`apps/api/src/contexts/orders/domain/entities/order.aggregate.ts`:

```ts
import type { DeliveryMethod, OrderStatus } from '@art-mento/shared-types';
import { AggregateRoot } from '../../../../system/ddd/aggregate-root';
import { newUuid } from '../../../../system/ddd/uuid';
import { OrderPlacedEvent } from '../events/order-placed.event';
import { InvalidTransitionError } from '../errors/invalid-transition.error';
import { Money } from '../value-objects/money.vo';
import { Phone } from '../value-objects/phone.vo';

export interface OrderLineProps {
  sku: string;
  quantity: number;
  unitPriceUah: number;
  specSnapshot: unknown;
}

export interface PlaceOrderProps {
  orderNumber: string;
  channel: string;
  lines: OrderLineProps[];
  shippingUah: number;
  deliveryMethod: DeliveryMethod;
  deliveryAddress: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  reservedUntil: Date;
  placedAt: Date;
  idempotencyKey: string;
}

export interface OrderProps extends PlaceOrderProps {
  id: string;
  status: OrderStatus;
  confirmationToken: string;
  subtotalUah: number;
  totalUah: number;
  paymentProvider: string | null;
  paymentReference: string | null;
}

export interface RestoreOrderProps extends OrderProps {}

export interface OrderTransition {
  from: OrderStatus;
  to: OrderStatus;
  actor: string;
  reason: string | null;
}

const ALLOWED: Record<OrderStatus, OrderStatus[]> = {
  pending: ['paid', 'cancelled'],
  paid: ['in_production', 'refunded'],
  in_production: ['shipped', 'refunded'],
  shipped: ['delivered'],
  delivered: ['refunded'],
  cancelled: [],
  refunded: [],
};

export class Order extends AggregateRoot {
  private readonly moves: OrderTransition[] = [];

  private constructor(
    id: string,
    private props: OrderProps,
  ) {
    super(id);
  }

  static place(props: PlaceOrderProps): Order {
    if (props.lines.length === 0) {
      throw new Error('an order needs at least one line');
    }

    Phone.of(props.customerPhone);

    const subtotal = props.lines.reduce(
      (total, line) => total.plus(Money.kopiyky(line.unitPriceUah).times(line.quantity)),
      Money.kopiyky(0),
    );
    const shipping = Money.kopiyky(props.shippingUah);
    const id = newUuid();

    const order = new Order(id, {
      ...props,
      id,
      status: 'pending',
      confirmationToken: newUuid(),
      subtotalUah: subtotal.value,
      totalUah: subtotal.plus(shipping).value,
      paymentProvider: null,
      paymentReference: null,
    });

    order.raise(
      new OrderPlacedEvent({
        orderId: id,
        orderNumber: props.orderNumber,
        totalUah: order.props.totalUah,
        skus: props.lines.map((line) => line.sku),
      }),
    );

    return order;
  }

  static restore(props: RestoreOrderProps): Order {
    return new Order(props.id, props);
  }

  get transitions(): OrderTransition[] {
    return this.moves;
  }

  pay(reference: string, provider: string): void {
    this.moveTo('paid', provider, null);
    this.props = { ...this.props, paymentProvider: provider, paymentReference: reference };
  }

  cancel(reason: string, actor: string): void {
    this.moveTo('cancelled', actor, reason);
  }

  toProps(): OrderProps {
    return this.props;
  }

  private moveTo(to: OrderStatus, actor: string, reason: string | null): void {
    const from = this.props.status;

    if (!ALLOWED[from].includes(to)) {
      throw new InvalidTransitionError(from, to);
    }

    this.props = { ...this.props, status: to };
    this.moves.push({ from, to, actor, reason });
  }
}
```

`pay` is here rather than in plan 2 because the whitelist is what makes the transition safe, and plan 2 only calls it.

- [x] **Step 7: Run both suites and watch them pass**

Run: `pnpm --filter @art-mento/api exec jest src/contexts/orders`
Expected: PASS, 16 tests. Then `pnpm --filter @art-mento/api exec tsc --noEmit`.

- [x] **Step 8: Commit**

```bash
git add apps/api/src/contexts/orders
git commit -m "feat: add the order aggregate and its money rules"
```

---

## Task 7: Persisting an order

**Files:**
- Create: `apps/api/src/contexts/orders/domain/repositories/order.repository.ts`
- Create: `apps/api/src/contexts/orders/infrastructure/db/order.entity.ts`, `order-line.entity.ts`, `order-event.entity.ts`
- Create: `apps/api/src/contexts/orders/infrastructure/db/mappers/order.mapper.ts`
- Create: `apps/api/src/contexts/orders/infrastructure/db/order.repository.ts`
- Test: `apps/api/test/order-repository.e2e-spec.ts`

**Interfaces:**
- Consumes: `Order`, `OrderProps` from Task 6
- Produces:

```ts
export interface OrderRepository {
  save(order: Order): Promise<void>;
  findById(id: string): Promise<Order | null>;
  findByIdempotencyKey(key: string): Promise<Order | null>;
  nextNumber(year: number): Promise<string>;
  findExpired(now: Date, limit: number): Promise<string[]>;
}

export interface OrderRepositoryFactory<TScope = unknown> {
  forScope(scope: TScope): OrderRepository;
}

export const ORDER_REPOSITORIES: unique symbol;
```

`save` writes the order, replaces its lines, and appends one `order_event` row per transition the aggregate recorded, then clears them.

- [x] **Step 1: Write the failing test**

`apps/api/test/order-repository.e2e-spec.ts`:

```ts
import { randomUUID } from 'node:crypto';
import appDataSource from '../src/database/data-source';
import { Order } from '../src/contexts/orders/domain/entities/order.aggregate';
import { TypeOrmOrderRepositoryFactory } from '../src/contexts/orders/infrastructure/db/order.repository';

describe('order repository', () => {
  const repositories = new TypeOrmOrderRepositoryFactory();

  const place = (over: Partial<{ idempotencyKey: string; orderNumber: string }> = {}) =>
    Order.place({
      orderNumber: 'AM-2026-0001',
      channel: 'checkout',
      lines: [
        { sku: 'AM-RING-W-16', quantity: 2, unitPriceUah: 4599000, specSnapshot: { fineness: '585' } },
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
    const repository = repositories.forScope(appDataSource.manager);

    await repository.save(order);
    const found = await repository.findById(order.id);

    expect(found).not.toBeNull();
    expect(found?.toProps().totalUah).toBe(9206000);
    expect(found?.toProps().lines).toHaveLength(1);
    expect(found?.toProps().lines[0].specSnapshot).toEqual({ fineness: '585' });
  });

  it('finds an order by the key that placed it', async () => {
    const key = randomUUID();
    const order = place({ idempotencyKey: key, orderNumber: `AM-2026-${(Date.now() + 1) % 10000}` });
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

    const rows = await appDataSource.query<{ to_status: string; actor: string }[]>(
      'SELECT to_status, actor FROM orders.order_event WHERE order_id = $1',
      [order.id],
    );

    expect(rows).toEqual([{ to_status: 'cancelled', actor: 'sweep' }]);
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
```

- [x] **Step 2: Run it and watch it fail**

Run: `pnpm --filter @art-mento/api test:e2e -- order-repository`
Expected: FAIL, cannot find `order.repository`.

- [x] **Step 3: Write the repository interface**

`apps/api/src/contexts/orders/domain/repositories/order.repository.ts`:

```ts
import type { Order } from '../entities/order.aggregate';

export interface OrderRepository {
  save(order: Order): Promise<void>;
  findById(id: string): Promise<Order | null>;
  findByIdempotencyKey(key: string): Promise<Order | null>;
  nextNumber(year: number): Promise<string>;
  findExpired(now: Date, limit: number): Promise<string[]>;
}

export interface OrderRepositoryFactory<TScope = unknown> {
  forScope(scope: TScope): OrderRepository;
}

export const ORDER_REPOSITORIES = Symbol('ORDER_REPOSITORIES');
```

- [x] **Step 4: Write the entities**

`apps/api/src/contexts/orders/infrastructure/db/order.entity.ts`:

```ts
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ schema: 'orders', name: 'order' })
export class OrderEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'order_number' })
  orderNumber!: string;

  @Column()
  status!: string;

  @Column()
  channel!: string;

  @Column()
  currency!: string;

  @Column({ name: 'subtotal_uah' })
  subtotalUah!: number;

  @Column({ name: 'shipping_uah' })
  shippingUah!: number;

  @Column({ name: 'total_uah' })
  totalUah!: number;

  @Column({ name: 'delivery_method' })
  deliveryMethod!: string;

  @Column({ name: 'delivery_address' })
  deliveryAddress!: string;

  @Column({ name: 'customer_name' })
  customerName!: string;

  @Column({ name: 'customer_phone' })
  customerPhone!: string;

  @Column({ name: 'customer_email', type: 'varchar', nullable: true })
  customerEmail!: string | null;

  @Column({ name: 'idempotency_key' })
  idempotencyKey!: string;

  @Column({ name: 'confirmation_token' })
  confirmationToken!: string;

  @Column({ name: 'payment_provider', type: 'varchar', nullable: true })
  paymentProvider!: string | null;

  @Column({ name: 'payment_reference', type: 'varchar', nullable: true })
  paymentReference!: string | null;

  @Column({ name: 'reserved_until', type: 'timestamptz' })
  reservedUntil!: Date;

  @Column({ name: 'placed_at', type: 'timestamptz' })
  placedAt!: Date;
}
```

`apps/api/src/contexts/orders/infrastructure/db/order-line.entity.ts`:

```ts
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ schema: 'orders', name: 'order_line' })
export class OrderLineEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'order_id' })
  orderId!: string;

  @Column()
  sku!: string;

  @Column()
  quantity!: number;

  @Column({ name: 'unit_price_uah' })
  unitPriceUah!: number;

  @Column({ name: 'line_total_uah' })
  lineTotalUah!: number;

  @Column({ name: 'spec_snapshot', type: 'jsonb' })
  specSnapshot!: unknown;
}
```

`apps/api/src/contexts/orders/infrastructure/db/order-event.entity.ts`:

```ts
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ schema: 'orders', name: 'order_event' })
export class OrderEventEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'order_id' })
  orderId!: string;

  @Column({ name: 'from_status', type: 'varchar', nullable: true })
  fromStatus!: string | null;

  @Column({ name: 'to_status' })
  toStatus!: string;

  @Column()
  actor!: string;

  @Column({ type: 'varchar', nullable: true })
  reason!: string | null;
}
```

- [x] **Step 5: Write the mapper and the repository**

`apps/api/src/contexts/orders/infrastructure/db/mappers/order.mapper.ts`:

```ts
import type { DeliveryMethod, OrderStatus } from '@art-mento/shared-types';
import { Order, type OrderLineProps } from '../../../domain/entities/order.aggregate';
import { OrderEntity } from '../order.entity';
import { OrderLineEntity } from '../order-line.entity';

export const toEntity = (order: Order): OrderEntity => {
  const props = order.toProps();
  const entity = new OrderEntity();

  entity.id = props.id;
  entity.orderNumber = props.orderNumber;
  entity.status = props.status;
  entity.channel = props.channel;
  entity.currency = 'UAH';
  entity.subtotalUah = props.subtotalUah;
  entity.shippingUah = props.shippingUah;
  entity.totalUah = props.totalUah;
  entity.deliveryMethod = props.deliveryMethod;
  entity.deliveryAddress = props.deliveryAddress;
  entity.customerName = props.customerName;
  entity.customerPhone = props.customerPhone;
  entity.customerEmail = props.customerEmail ?? null;
  entity.idempotencyKey = props.idempotencyKey;
  entity.confirmationToken = props.confirmationToken;
  entity.paymentProvider = props.paymentProvider;
  entity.paymentReference = props.paymentReference;
  entity.reservedUntil = props.reservedUntil;
  entity.placedAt = props.placedAt;

  return entity;
};

export const toLineEntities = (order: Order): OrderLineEntity[] =>
  order.toProps().lines.map((line) => {
    const entity = new OrderLineEntity();

    entity.orderId = order.id;
    entity.sku = line.sku;
    entity.quantity = line.quantity;
    entity.unitPriceUah = line.unitPriceUah;
    entity.lineTotalUah = line.unitPriceUah * line.quantity;
    entity.specSnapshot = line.specSnapshot;

    return entity;
  });

export const toAggregate = (entity: OrderEntity, lines: OrderLineEntity[]): Order =>
  Order.restore({
    id: entity.id,
    orderNumber: entity.orderNumber,
    status: entity.status as OrderStatus,
    channel: entity.channel,
    confirmationToken: entity.confirmationToken,
    lines: lines.map<OrderLineProps>((line) => ({
      sku: line.sku,
      quantity: line.quantity,
      unitPriceUah: line.unitPriceUah,
      specSnapshot: line.specSnapshot,
    })),
    subtotalUah: entity.subtotalUah,
    shippingUah: entity.shippingUah,
    totalUah: entity.totalUah,
    deliveryMethod: entity.deliveryMethod as DeliveryMethod,
    deliveryAddress: entity.deliveryAddress,
    customerName: entity.customerName,
    customerPhone: entity.customerPhone,
    customerEmail: entity.customerEmail,
    idempotencyKey: entity.idempotencyKey,
    paymentProvider: entity.paymentProvider,
    paymentReference: entity.paymentReference,
    reservedUntil: entity.reservedUntil,
    placedAt: entity.placedAt,
  });
```

`apps/api/src/contexts/orders/infrastructure/db/order.repository.ts`:

```ts
import type { EntityManager } from 'typeorm';
import { OrderNumber } from '../../domain/value-objects/order-number.vo';
import type { Order } from '../../domain/entities/order.aggregate';
import type {
  OrderRepository,
  OrderRepositoryFactory,
} from '../../domain/repositories/order.repository';
import { OrderEntity } from './order.entity';
import { OrderLineEntity } from './order-line.entity';
import { OrderEventEntity } from './order-event.entity';
import { toAggregate, toEntity, toLineEntities } from './mappers/order.mapper';

class TypeOrmOrderRepository implements OrderRepository {
  constructor(private readonly manager: EntityManager) {}

  async save(order: Order): Promise<void> {
    await this.manager.getRepository(OrderEntity).save(toEntity(order));
    await this.manager.getRepository(OrderLineEntity).delete({ orderId: order.id });
    await this.manager.getRepository(OrderLineEntity).save(toLineEntities(order));

    const transitions = order.transitions.splice(0, order.transitions.length);

    for (const move of transitions) {
      const event = new OrderEventEntity();
      event.orderId = order.id;
      event.fromStatus = move.from;
      event.toStatus = move.to;
      event.actor = move.actor;
      event.reason = move.reason;

      await this.manager.getRepository(OrderEventEntity).save(event);
    }
  }

  async findById(id: string): Promise<Order | null> {
    const entity = await this.manager.getRepository(OrderEntity).findOneBy({ id });

    return entity ? await this.hydrate(entity) : null;
  }

  async findByIdempotencyKey(key: string): Promise<Order | null> {
    const entity = await this.manager
      .getRepository(OrderEntity)
      .findOneBy({ idempotencyKey: key });

    return entity ? await this.hydrate(entity) : null;
  }

  async nextNumber(year: number): Promise<string> {
    const rows = await this.manager.query<{ last: number }[]>(
      `INSERT INTO orders.order_number_seq (year, last)
       VALUES ($1, 1)
       ON CONFLICT (year) DO UPDATE SET last = orders.order_number_seq.last + 1
       RETURNING last`,
      [year],
    );

    return OrderNumber.forYear(year, rows[0].last).value;
  }

  async findExpired(now: Date, limit: number): Promise<string[]> {
    const rows = await this.manager.query<{ id: string }[]>(
      `SELECT id FROM orders."order"
       WHERE status = 'pending' AND reserved_until < $1
       ORDER BY reserved_until
       LIMIT $2`,
      [now, limit],
    );

    return rows.map((row) => row.id);
  }

  private async hydrate(entity: OrderEntity): Promise<Order> {
    const lines = await this.manager
      .getRepository(OrderLineEntity)
      .findBy({ orderId: entity.id });

    return toAggregate(entity, lines);
  }
}

export class TypeOrmOrderRepositoryFactory implements OrderRepositoryFactory<EntityManager> {
  forScope(scope: EntityManager): OrderRepository {
    return new TypeOrmOrderRepository(scope);
  }
}
```

- [x] **Step 6: Run it and watch it pass**

Run: `pnpm --filter @art-mento/api test:e2e -- order-repository`
Expected: PASS, 5 tests. Then `pnpm --filter @art-mento/api exec tsc --noEmit` and `pnpm --filter @art-mento/api lint`.

- [x] **Step 7: Commit**

```bash
git add apps/api/src/contexts/orders apps/api/test/order-repository.e2e-spec.ts
git commit -m "feat: persist an order and its audit trail"
```

---

## Task 8: Placing an order

**Files:**
- Create: `apps/api/src/contexts/orders/application/commands/place-order.handler.ts`
- Create: `apps/api/src/contexts/orders/domain/errors/price-changed.error.ts`, `empty-cart.error.ts`
- Create: `apps/api/src/contexts/orders/application/queries/get-order-by-token.query.ts`
- Create: `apps/api/src/contexts/orders/api/orders.controller.ts`, `apps/api/src/contexts/orders/orders.module.ts`, `apps/api/src/contexts/orders/public-api.ts`
- Modify: `apps/api/src/app.module.ts`
- Test: `apps/api/test/orders-api.e2e-spec.ts`

**Interfaces:**
- Consumes: `CartPublicApi` (read, clear), `CatalogPublicApi.snapshotLines`, `InventoryPublicApi.reserve`, `ORDER_REPOSITORIES`, `Order`, `DELIVERY_METHODS`, `placeOrderInputSchema`, `OutboxService`
- Produces: `POST /orders`, `GET /orders/by-token/:token`; `OrdersPublicApi.findByToken`

`CartPublicApi.read` needs the manager-scoped catalog, but the cart lives in Redis and cannot join the transaction. So the cart is read **before** the transaction opens, and cleared **after** it commits. The order is built from the lines the cart returned, repriced inside the transaction.

- [x] **Step 1: Write the failing test**

`apps/api/test/orders-api.e2e-spec.ts`:

```ts
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { OrderView, PlacedOrder } from '@art-mento/shared-types';
import { AppModule } from '../src/app.module';
import { DomainErrorFilter } from '../src/system/http/domain-error.filter';
import appDataSource from '../src/database/data-source';
import { createContentFixtures, type ContentFixtures } from './published-product.fixture';

describe('orders HTTP surface', () => {
  let app: INestApplication;
  let fixtures: ContentFixtures;
  let sku: string;
  let priceUah: number;

  const http = () => request(app.getHttpServer() as Server);
  const session = () => randomUUID();

  const body = (over: Record<string, unknown> = {}) => ({
    customerName: 'Оксана Левченко',
    customerPhone: '+380671234567',
    deliveryMethod: 'nova-poshta-branch',
    deliveryAddress: 'Київ, відділення 123',
    expectedTotalUah: priceUah + 8000,
    idempotencyKey: randomUUID(),
    ...over,
  });

  const withCart = async (quantity = 1): Promise<string> => {
    const id = session();
    await http().post('/api/cart/items').set('x-cart-session', id).send({ sku, quantity }).expect(200);

    return id;
  };

  const setStock = async (count: number): Promise<void> => {
    await appDataSource.query('UPDATE inventory.stock_item SET stock_count = $2 WHERE sku = $1', [
      sku,
      count,
    ]);
  };

  beforeAll(async () => {
    await appDataSource.initialize();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new DomainErrorFilter());
    await app.init();

    fixtures = createContentFixtures(appDataSource);
    const product = await fixtures.publishedProduct();
    sku = product.sku;
    priceUah = product.priceUah;
    await setStock(9);
  });

  afterAll(async () => {
    await appDataSource.query('TRUNCATE orders."order" CASCADE');
    await appDataSource.query('TRUNCATE orders.order_number_seq');
    await appDataSource.query('TRUNCATE inventory.reservation');
    await fixtures.teardown();
    await app.close();
    await appDataSource.destroy();
  });

  it('places an order, reserves the stock and empties the cart', async () => {
    const id = await withCart(2);

    const response = await http()
      .post('/api/orders')
      .set('x-cart-session', id)
      .send(body({ expectedTotalUah: priceUah * 2 + 8000 }))
      .expect(201);

    const placed = response.body as PlacedOrder;
    expect(placed.order.orderNumber).toMatch(/^AM-\d{4}-\d{4,}$/);
    expect(placed.order.status).toBe('pending');
    expect(placed.order.lines).toHaveLength(1);
    expect(placed.order.subtotalUah).toBe(priceUah * 2);
    expect(placed.order.shippingUah).toBe(8000);
    expect(placed.order.totalUah).toBe(priceUah * 2 + 8000);
    expect(placed.confirmationToken).toMatch(/^[0-9a-f-]{36}$/);

    const reserved = await appDataSource.query<{ reserved_count: number }[]>(
      'SELECT reserved_count FROM inventory.stock_item WHERE sku = $1',
      [sku],
    );
    expect(reserved[0].reserved_count).toBe(2);

    const cart = await http().get('/api/cart').set('x-cart-session', id).expect(200);
    expect((cart.body as { itemCount: number }).itemCount).toBe(0);
  });

  it('snapshots what was sold, so a later edit cannot rewrite it', async () => {
    const id = await withCart();

    const response = await http().post('/api/orders').set('x-cart-session', id).send(body()).expect(201);

    const rows = await appDataSource.query<{ spec_snapshot: { fineness: string } }[]>(
      `SELECT spec_snapshot FROM orders.order_line WHERE sku = $1 ORDER BY id DESC LIMIT 1`,
      [sku],
    );
    expect(rows[0].spec_snapshot.fineness).toBe('585');
    expect((response.body as PlacedOrder).order.status).toBe('pending');
  });

  it('refuses a cart with nothing in it', async () => {
    await http()
      .post('/api/orders')
      .set('x-cart-session', session())
      .send(body())
      .expect(400);
  });

  it('refuses a total the buyer was not shown', async () => {
    const id = await withCart();

    const response = await http()
      .post('/api/orders')
      .set('x-cart-session', id)
      .send(body({ expectedTotalUah: 1 }))
      .expect(409);

    const error = response.body as { error: { code: string; details: { lines: unknown[] } } };
    expect(error.error.code).toBe('PRICE_CHANGED');
    expect(error.error.details.lines).toBeDefined();
  });

  it('refuses to sell more than is left, and reserves nothing', async () => {
    await setStock(1);
    const id = await withCart(3);

    const response = await http().post('/api/orders').set('x-cart-session', id).send(
      body({ expectedTotalUah: priceUah * 3 + 8000 }),
    );

    expect(response.status).toBe(409);
    expect((response.body as { error: { code: string } }).error.code).toBe('STOCK_INSUFFICIENT');

    const reserved = await appDataSource.query<{ reserved_count: number }[]>(
      'SELECT reserved_count FROM inventory.stock_item WHERE sku = $1',
      [sku],
    );
    expect(reserved[0].reserved_count).toBe(0);
    await setStock(9);
  });

  it('answers the first order when the same key is submitted twice', async () => {
    const id = await withCart();
    const payload = body();

    const first = await http().post('/api/orders').set('x-cart-session', id).send(payload).expect(201);
    const second = await http().post('/api/orders').set('x-cart-session', id).send(payload).expect(200);

    expect((second.body as PlacedOrder).order.orderNumber).toBe(
      (first.body as PlacedOrder).order.orderNumber,
    );
  });

  it('refuses a cart call with no session header', async () => {
    await http().post('/api/orders').send(body()).expect(400);
  });

  it('reads an order back by its confirmation token, and not by its number', async () => {
    const id = await withCart();
    const placed = (
      await http().post('/api/orders').set('x-cart-session', id).send(body()).expect(201)
    ).body as PlacedOrder;

    const found = await http().get(`/api/orders/by-token/${placed.confirmationToken}`).expect(200);
    expect((found.body as OrderView).orderNumber).toBe(placed.order.orderNumber);

    await http().get(`/api/orders/by-token/${randomUUID()}`).expect(404);
  });
});
```

- [x] **Step 2: Run it and watch it fail**

Run: `pnpm --filter @art-mento/api test:e2e -- orders-api`
Expected: FAIL, every route 404 because no controller exists.

- [x] **Step 3: Write the errors**

`apps/api/src/contexts/orders/domain/errors/price-changed.error.ts`:

```ts
import { DomainError } from '../../../../system/errors/domain.error';

export interface PriceChangedLine {
  sku: string;
  wasUah: number;
  nowUah: number;
}

export class PriceChangedError extends DomainError {
  readonly code = 'PRICE_CHANGED';

  constructor(lines: PriceChangedLine[], expectedTotalUah: number, actualTotalUah: number) {
    super('the price changed before this order was placed', {
      lines,
      expectedTotalUah,
      actualTotalUah,
    });
  }
}
```

`apps/api/src/contexts/orders/domain/errors/empty-cart.error.ts`:

```ts
import { ValidationFailedError } from '../../../../system/errors/validation-failed.error';

export class EmptyCartError extends ValidationFailedError {
  constructor() {
    super([{ path: 'cart', message: 'has nothing to order' }]);
  }
}
```

- [x] **Step 4: Write the handler**

`apps/api/src/contexts/orders/application/commands/place-order.handler.ts`:

```ts
import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import {
  DELIVERY_METHODS,
  ORDER_RESERVATION_MINUTES,
  type PlaceOrderInput,
} from '@art-mento/shared-types';
import { CartPublicApi } from '../../../cart/public-api';
import { CatalogPublicApi } from '../../../catalog/public-api';
import { InventoryPublicApi } from '../../../inventory/public-api';
import { OutboxService } from '../../../../system/outbox/outbox.service';
import { Order } from '../../domain/entities/order.aggregate';
import { EmptyCartError } from '../../domain/errors/empty-cart.error';
import {
  PriceChangedError,
  type PriceChangedLine,
} from '../../domain/errors/price-changed.error';
import {
  ORDER_REPOSITORIES,
  type OrderRepositoryFactory,
} from '../../domain/repositories/order.repository';

export interface PlaceOrderCommand {
  sessionId: string;
  input: PlaceOrderInput;
}

@Injectable()
export class PlaceOrderHandler {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ORDER_REPOSITORIES)
    private readonly repositories: OrderRepositoryFactory<EntityManager>,
    private readonly carts: CartPublicApi,
    private readonly catalog: CatalogPublicApi,
  ) {}

  async execute({ sessionId, input }: PlaceOrderCommand): Promise<{ id: string; replayed: boolean }> {
    const existing = await this.repositories
      .forScope(this.dataSource.manager)
      .findByIdempotencyKey(input.idempotencyKey);

    if (existing) {
      return { id: existing.id, replayed: true };
    }

    const cart = await this.carts.read(sessionId);

    if (cart.lines.length === 0) {
      throw new EmptyCartError();
    }

    const shippingUah = DELIVERY_METHODS[input.deliveryMethod].priceUah;

    const id = await this.dataSource.transaction(async (manager) => {
      const repository = this.repositories.forScope(manager);
      const priced = await this.catalog.snapshotLines(cart.lines.map((line) => line.sku));

      const changed: PriceChangedLine[] = [];
      const lines = cart.lines.map((line) => {
        const match = priced.find((candidate) => candidate.sku === line.sku);

        if (!match) {
          changed.push({ sku: line.sku, wasUah: line.unitPriceUah, nowUah: 0 });

          return null;
        }

        if (match.priceUah !== line.unitPriceUah) {
          changed.push({ sku: line.sku, wasUah: line.unitPriceUah, nowUah: match.priceUah });
        }

        return {
          sku: line.sku,
          quantity: line.quantity,
          unitPriceUah: match.priceUah,
          specSnapshot: {
            slug: match.slug,
            name: match.name,
            metal: match.metal,
            metalColor: match.metalColor,
            size: match.size,
            fineness: match.fineness,
            hasAssayMark: match.hasAssayMark,
            weightGrams: match.weightGrams,
            stones: match.stones,
          },
        };
      });

      const subtotal = lines.reduce(
        (total, line) => total + (line ? line.unitPriceUah * line.quantity : 0),
        0,
      );

      if (changed.length > 0 || subtotal + shippingUah !== input.expectedTotalUah) {
        throw new PriceChangedError(changed, input.expectedTotalUah, subtotal + shippingUah);
      }

      const placedAt = new Date();
      const order = Order.place({
        orderNumber: await repository.nextNumber(placedAt.getUTCFullYear()),
        channel: 'checkout',
        lines: lines.filter((line): line is NonNullable<typeof line> => line !== null),
        shippingUah,
        deliveryMethod: input.deliveryMethod,
        deliveryAddress: input.deliveryAddress,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerEmail: input.customerEmail ?? null,
        reservedUntil: new Date(placedAt.getTime() + ORDER_RESERVATION_MINUTES * 60_000),
        placedAt,
        idempotencyKey: input.idempotencyKey,
      });

      await new InventoryPublicApi(manager).reserve(
        order.id,
        order.toProps().lines.map((line) => ({ sku: line.sku, quantity: line.quantity })),
      );

      await repository.save(order);
      await new OutboxService(manager).add(order.pullEvents());

      return order.id;
    });

    await this.carts.clear(sessionId);

    return { id, replayed: false };
  }
}
```

The cart is cleared after the commit, never inside it: Redis cannot roll back with Postgres, so a cart emptied by a transaction that then failed would lose the buyer's basket.

- [x] **Step 5: Write the query, the controller, the module and the facade**

`apps/api/src/contexts/orders/application/queries/get-order-by-token.query.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { OrderView } from '@art-mento/shared-types';

interface OrderRow {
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

@Injectable()
export class GetOrderByTokenQuery {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async execute(token: string): Promise<OrderView | null> {
    const rows = await this.dataSource.query<OrderRow[]>(
      `SELECT o.order_number, o.status, o.subtotal_uah, o.shipping_uah, o.total_uah,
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
      orderNumber: row.order_number,
      status: row.status,
      lines: row.lines,
      subtotalUah: row.subtotal_uah,
      shippingUah: row.shipping_uah,
      totalUah: row.total_uah,
      currency: 'UAH',
      delivery: { method: row.delivery_method, address: row.delivery_address },
      customer: {
        name: row.customer_name,
        phone: row.customer_phone,
        email: row.customer_email,
      },
      placedAt: row.placed_at.toISOString(),
    };
  }
}
```

`apps/api/src/contexts/orders/api/orders.controller.ts`:

```ts
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  cartSessionIdSchema,
  placeOrderInputSchema,
  type OrderView,
  type PlaceOrderInput,
  type PlacedOrder,
} from '@art-mento/shared-types';
import { ZodBodyPipe } from '../../../system/http/zod-body.pipe';
import { OrderNotFoundError } from '../domain/errors/order-not-found.error';
import { PlaceOrderHandler } from '../application/commands/place-order.handler';
import { GetOrderByTokenQuery } from '../application/queries/get-order-by-token.query';
import { OrdersPublicApi } from '../public-api';

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly place: PlaceOrderHandler,
    private readonly byToken: GetOrderByTokenQuery,
    private readonly orders: OrdersPublicApi,
  ) {}

  @Post()
  @HttpCode(201)
  async placeOrder(
    @Body(new ZodBodyPipe(placeOrderInputSchema)) input: PlaceOrderInput,
    @Res({ passthrough: true }) response: Response,
    @Headers('x-cart-session') sessionId?: string,
  ): Promise<PlacedOrder> {
    const session = cartSessionIdSchema.safeParse(sessionId?.trim());

    if (!session.success) {
      throw new BadRequestException('x-cart-session is required');
    }

    const { id, replayed } = await this.place.execute({ sessionId: session.data, input });

    if (replayed) {
      response.status(200);
    }

    const placed = await this.orders.findPlaced(id);

    if (!placed) {
      throw new OrderNotFoundError(id);
    }

    return placed;
  }

  @Get('by-token/:token')
  async readByToken(@Param('token') token: string): Promise<OrderView> {
    const view = await this.byToken.execute(token);

    if (!view) {
      throw new OrderNotFoundError(token);
    }

    return view;
  }
}
```

`apps/api/src/contexts/orders/domain/errors/order-not-found.error.ts`:

```ts
import { DomainError } from '../../../../system/errors/domain.error';

export class OrderNotFoundError extends DomainError {
  readonly code = 'NOT_FOUND';

  constructor(reference: string) {
    super('no order matches that reference', { reference });
  }
}
```

`apps/api/src/contexts/orders/public-api.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { PlacedOrder } from '@art-mento/shared-types';
import { GetOrderByTokenQuery } from './application/queries/get-order-by-token.query';

@Injectable()
export class OrdersPublicApi {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly byToken: GetOrderByTokenQuery,
  ) {}

  async findPlaced(id: string): Promise<PlacedOrder | null> {
    const rows = await this.dataSource.query<{ confirmation_token: string }[]>(
      'SELECT confirmation_token FROM orders."order" WHERE id = $1',
      [id],
    );

    if (rows.length === 0) {
      return null;
    }

    const order = await this.byToken.execute(rows[0].confirmation_token);

    return order ? { order, confirmationToken: rows[0].confirmation_token } : null;
  }
}
```

`apps/api/src/contexts/orders/orders.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { CartModule } from '../cart/cart.module';
import { CatalogModule } from '../catalog/catalog.module';
import { OrdersController } from './api/orders.controller';
import { PlaceOrderHandler } from './application/commands/place-order.handler';
import { GetOrderByTokenQuery } from './application/queries/get-order-by-token.query';
import { ORDER_REPOSITORIES } from './domain/repositories/order.repository';
import { TypeOrmOrderRepositoryFactory } from './infrastructure/db/order.repository';
import { OrdersPublicApi } from './public-api';

@Module({
  imports: [CartModule, CatalogModule],
  controllers: [OrdersController],
  providers: [
    PlaceOrderHandler,
    GetOrderByTokenQuery,
    OrdersPublicApi,
    { provide: ORDER_REPOSITORIES, useClass: TypeOrmOrderRepositoryFactory },
  ],
  exports: [OrdersPublicApi],
})
export class OrdersModule {}
```

In `app.module.ts`, add `OrdersModule` to `imports`. `CartModule` must export `CartPublicApi` — it already does.

- [x] **Step 6: Run it and watch it pass**

Run: `pnpm --filter @art-mento/api test:e2e -- orders-api`
Expected: PASS, 8 tests. Then the whole suite: `pnpm --filter @art-mento/api test:e2e`, `pnpm --filter @art-mento/api exec tsc --noEmit`, `pnpm --filter @art-mento/api lint`.

- [x] **Step 7: Commit**

```bash
git add apps/api/src apps/api/test/orders-api.e2e-spec.ts
git commit -m "feat: place an order that reserves stock"
```

---

## Task 9: Giving back what a vanished buyer holds

**Files:**
- Create: `apps/api/src/contexts/orders/application/jobs/release-expired-reservations.job.ts`
- Modify: `apps/api/src/contexts/orders/orders.module.ts`
- Test: `apps/api/test/reservation-sweep.e2e-spec.ts`

**Interfaces:**
- Consumes: `ORDER_REPOSITORIES`, `InventoryPublicApi.release`, `OutboxService`
- Produces: `ReleaseExpiredReservationsJob.run(): Promise<number>` — the number of orders it cancelled. The `@Cron` decorator calls `run` every minute; the test calls it directly so it never waits on a timer.

- [x] **Step 1: Write the failing test**

`apps/api/test/reservation-sweep.e2e-spec.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import type { PlacedOrder } from '@art-mento/shared-types';
import { AppModule } from '../src/app.module';
import { DomainErrorFilter } from '../src/system/http/domain-error.filter';
import { ReleaseExpiredReservationsJob } from '../src/contexts/orders/application/jobs/release-expired-reservations.job';
import appDataSource from '../src/database/data-source';
import { createContentFixtures, type ContentFixtures } from './published-product.fixture';

describe('reservation sweep', () => {
  let app: INestApplication;
  let job: ReleaseExpiredReservationsJob;
  let fixtures: ContentFixtures;
  let sku: string;
  let priceUah: number;

  const http = () => request(app.getHttpServer() as Server);

  const placeOrder = async (): Promise<PlacedOrder> => {
    const id = randomUUID();
    await http().post('/api/cart/items').set('x-cart-session', id).send({ sku, quantity: 2 }).expect(200);

    const response = await http()
      .post('/api/orders')
      .set('x-cart-session', id)
      .send({
        customerName: 'Оксана Левченко',
        customerPhone: '+380671234567',
        deliveryMethod: 'ukrposhta',
        deliveryAddress: 'Київ, відділення 1',
        expectedTotalUah: priceUah * 2 + 5500,
        idempotencyKey: randomUUID(),
      })
      .expect(201);

    return response.body as PlacedOrder;
  };

  const reservedCount = async (): Promise<number> => {
    const rows = await appDataSource.query<{ reserved_count: number }[]>(
      'SELECT reserved_count FROM inventory.stock_item WHERE sku = $1',
      [sku],
    );

    return rows[0].reserved_count;
  };

  beforeAll(async () => {
    await appDataSource.initialize();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new DomainErrorFilter());
    await app.init();
    job = moduleRef.get(ReleaseExpiredReservationsJob);

    fixtures = createContentFixtures(appDataSource);
    const product = await fixtures.publishedProduct();
    sku = product.sku;
    priceUah = product.priceUah;
    await appDataSource.query('UPDATE inventory.stock_item SET stock_count = 9 WHERE sku = $1', [sku]);
  });

  afterAll(async () => {
    await appDataSource.query('TRUNCATE orders."order" CASCADE');
    await appDataSource.query('TRUNCATE orders.order_number_seq');
    await appDataSource.query('TRUNCATE inventory.reservation');
    await fixtures.teardown();
    await app.close();
    await appDataSource.destroy();
  });

  it('leaves a fresh order alone', async () => {
    await placeOrder();

    expect(await job.run()).toBe(0);
    expect(await reservedCount()).toBe(2);
  });

  it('gives the stock back and cancels the order once the hold runs out', async () => {
    const placed = await placeOrder();
    await appDataSource.query(
      `UPDATE orders."order" SET reserved_until = now() - interval '1 minute'
       WHERE order_number = $1`,
      [placed.order.orderNumber],
    );
    const before = await reservedCount();

    expect(await job.run()).toBe(1);

    expect(await reservedCount()).toBe(before - 2);

    const found = await http().get(`/api/orders/by-token/${placed.confirmationToken}`).expect(200);
    expect((found.body as { status: string }).status).toBe('cancelled');
  });

  it('writes the reason an operator will need', async () => {
    const placed = await placeOrder();
    await appDataSource.query(
      `UPDATE orders."order" SET reserved_until = now() - interval '1 minute'
       WHERE order_number = $1`,
      [placed.order.orderNumber],
    );

    await job.run();

    const rows = await appDataSource.query<{ actor: string; reason: string }[]>(
      `SELECT e.actor, e.reason FROM orders.order_event e
       JOIN orders."order" o ON o.id = e.order_id
       WHERE o.order_number = $1 AND e.to_status = 'cancelled'`,
      [placed.order.orderNumber],
    );

    expect(rows[0]).toEqual({ actor: 'sweep', reason: 'reservation expired' });
  });

  it('is safe to run when nothing has expired', async () => {
    expect(await job.run()).toBe(0);
  });
});
```

- [x] **Step 2: Run it and watch it fail**

Run: `pnpm --filter @art-mento/api test:e2e -- reservation-sweep`
Expected: FAIL, cannot find `release-expired-reservations.job`.

- [x] **Step 3: Write the job**

`apps/api/src/contexts/orders/application/jobs/release-expired-reservations.job.ts`:

```ts
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import { InventoryPublicApi } from '../../../inventory/public-api';
import { OutboxService } from '../../../../system/outbox/outbox.service';
import {
  ORDER_REPOSITORIES,
  type OrderRepositoryFactory,
} from '../../domain/repositories/order.repository';

const BATCH = 50;
const SWEEP_INTERVAL_MS = 60_000;

@Injectable()
export class ReleaseExpiredReservationsJob {
  private readonly logger = new Logger(ReleaseExpiredReservationsJob.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ORDER_REPOSITORIES)
    private readonly repositories: OrderRepositoryFactory<EntityManager>,
  ) {}

  @Interval(SWEEP_INTERVAL_MS)
  async sweep(): Promise<void> {
    const cancelled = await this.run();

    if (cancelled > 0) {
      this.logger.log(`released ${cancelled} expired reservations`);
    }
  }

  async run(): Promise<number> {
    const expired = await this.repositories
      .forScope(this.dataSource.manager)
      .findExpired(new Date(), BATCH);

    let cancelled = 0;

    for (const id of expired) {
      await this.dataSource.transaction(async (manager) => {
        const repository = this.repositories.forScope(manager);
        const order = await repository.findById(id);

        if (!order || order.toProps().status !== 'pending') {
          return;
        }

        await new InventoryPublicApi(manager).release(order.id);
        order.cancel('reservation expired', 'sweep');
        await repository.save(order);
        await new OutboxService(manager).add(order.pullEvents());

        cancelled += 1;
      });
    }

    return cancelled;
  }
}
```

Add `ReleaseExpiredReservationsJob` to the `providers` of `orders.module.ts`. `ScheduleModule.forRoot()` is already registered — in `src/system/outbox/outbox.module.ts`, not in `app.module.ts` — and `forRoot` registers the scheduler globally, so this job needs no module of its own and `OrdersModule` must not call `forRoot` again. `@Interval` rather than `@Cron` is deliberate: `outbox-publisher.worker.ts` already schedules with `@Interval`, and one scheduling idiom per codebase is worth more than a cron string's precision for a job that only needs to run about every minute.

The status is re-checked inside the transaction because a webhook in plan 2 may have paid the order between the query and the lock.

- [x] **Step 4: Run it and watch it pass**

Run: `pnpm --filter @art-mento/api test:e2e -- reservation-sweep`
Expected: PASS, 4 tests. Then `pnpm --filter @art-mento/api test:e2e`, `tsc --noEmit`, `lint`.

- [x] **Step 5: Commit**

```bash
git add apps/api/src/contexts/orders apps/api/test/reservation-sweep.e2e-spec.ts
git commit -m "feat: release reservations a buyer abandoned"
```

---

## Task 10: The order proxy

**Files:**
- Create: `apps/web/src/shared/api/orders.ts`
- Create: `apps/web/src/app/api/orders/route.ts`, `apps/web/src/app/api/orders/[token]/route.ts`
- Test: `apps/web/src/app/api/orders/route.spec.ts`

**Interfaces:**
- Consumes: `CART_COOKIE`, `existingSession` from `@/shared/api/cart-session`, `PlacedOrder` and `OrderView` from `@art-mento/shared-types`
- Produces: `placeOrder(sessionId, input)`, `readOrder(token)` from `shared/api/orders.ts`

Route modules export handlers only — `next build` type-checks them against generated types and rejects anything else. Helpers belong in `shared/api/`.

- [x] **Step 1: Write the failing test**

`apps/web/src/app/api/orders/route.spec.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const SESSION = '9f1d2c3b-4a5e-6f70-8192-a3b4c5d6e7f8';
const cookieStore = new Map<string, { value: string }>();

vi.mock('next/headers', () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) => cookieStore.get(name),
      set: vi.fn(),
    }),
}));

const placed = {
  order: {
    orderNumber: 'AM-2026-0001',
    status: 'pending',
    lines: [],
    subtotalUah: 4599000,
    shippingUah: 8000,
    totalUah: 4607000,
    currency: 'UAH',
    delivery: { method: 'ukrposhta', address: 'Київ' },
    customer: { name: 'Оксана', phone: '+380671234567' },
    placedAt: '2026-08-23T10:00:00.000Z',
  },
  confirmationToken: 'b1c2d3e4-f5a6-7890-b1c2-d3e4f5a67890',
};

const body = {
  customerName: 'Оксана Левченко',
  customerPhone: '+380671234567',
  deliveryMethod: 'ukrposhta',
  deliveryAddress: 'Київ, відділення 1',
  expectedTotalUah: 4607000,
  idempotencyKey: 'c1d2e3f4-a5b6-7890-c1d2-e3f4a5b67890',
};

describe('POST /api/orders', () => {
  let calls: { url: string; headers: Record<string, string> }[];

  beforeEach(() => {
    vi.resetModules();
    cookieStore.clear();
    calls = [];
    process.env.API_URL = 'http://api.test/api';
    global.fetch = ((url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string> });

      return Promise.resolve(new Response(JSON.stringify(placed), { status: 201 }));
    }) as unknown as typeof fetch;
  });

  it('refuses to place an order without a cart session', async () => {
    const { POST } = await import('./route');

    const response = await POST(
      new Request('http://localhost:3000/api/orders', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );

    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('forwards the session and answers the placed order', async () => {
    cookieStore.set('artmento_cart', { value: SESSION });
    const { POST } = await import('./route');

    const response = await POST(
      new Request('http://localhost:3000/api/orders', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );

    expect(calls[0].url).toBe('http://api.test/api/orders');
    expect(calls[0].headers['x-cart-session']).toBe(SESSION);
    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('passes a price change back with the lines that moved', async () => {
    cookieStore.set('artmento_cart', { value: SESSION });
    global.fetch = (() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: {
              code: 'PRICE_CHANGED',
              message: 'the price changed',
              details: { lines: [{ sku: 'AM-1', wasUah: 100, nowUah: 200 }] },
            },
          }),
          { status: 409 },
        ),
      )) as unknown as typeof fetch;
    const { POST } = await import('./route');

    const response = await POST(
      new Request('http://localhost:3000/api/orders', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );

    expect(response.status).toBe(409);
    const parsed = (await response.json()) as { error: { code: string; details: unknown } };
    expect(parsed.error.code).toBe('PRICE_CHANGED');
    expect(parsed.error.details).toEqual({ lines: [{ sku: 'AM-1', wasUah: 100, nowUah: 200 }] });
  });
});
```

- [x] **Step 2: Run it and watch it fail**

Run: `pnpm --filter @art-mento/web exec vitest run src/app/api/orders`
Expected: FAIL, cannot find `./route`.

- [x] **Step 3: Write the client**

`apps/web/src/shared/api/orders.ts`:

```ts
import type { OrderView, PlaceOrderInput, PlacedOrder } from '@art-mento/shared-types';
import { CartApiError } from './cart';

const baseUrl = (): string => {
  const url = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL;

  if (!url) {
    throw new Error('API_URL is not configured, refusing to guess the api host');
  }

  return url;
};

const call = async <T>(
  path: string,
  init: RequestInit,
  sessionId?: string,
): Promise<T> => {
  const response = await fetch(`${baseUrl()}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      'content-type': 'application/json',
      ...(sessionId ? { 'x-cart-session': sessionId } : {}),
    },
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: { code?: string; message?: string; details?: unknown };
  };

  if (!response.ok) {
    throw new CartApiError(
      response.status,
      payload.error?.code ?? 'INTERNAL',
      payload.error?.message ?? 'the order could not be placed',
      payload.error?.details,
    );
  }

  return payload as T;
};

export const placeOrder = (sessionId: string, input: PlaceOrderInput): Promise<PlacedOrder> =>
  call<PlacedOrder>('/orders', { method: 'POST', body: JSON.stringify(input) }, sessionId);

export const readOrder = (token: string): Promise<OrderView> =>
  call<OrderView>(`/orders/by-token/${encodeURIComponent(token)}`, { method: 'GET' });
```

`CartApiError` gains an optional fourth constructor parameter, `readonly details?: unknown`, so a `PRICE_CHANGED` body survives the hop. Add it to `apps/web/src/shared/api/cart.ts` without changing its existing three.

- [x] **Step 4: Write the routes**

`apps/web/src/app/api/orders/route.ts`:

```ts
import { placeOrder } from '@/shared/api/orders';
import { answerOrder, existingSession } from '@/shared/api/cart-session';

export async function POST(request: Request): Promise<Response> {
  const session = await existingSession();

  if (!session) {
    return Response.json(
      { error: { code: 'VALIDATION_FAILED', message: 'there is no cart to order from' } },
      { status: 400, headers: { 'cache-control': 'no-store' } },
    );
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  return answerOrder(() => placeOrder(session, body as never), 201);
}
```

`apps/web/src/app/api/orders/[token]/route.ts`:

```ts
import { readOrder } from '@/shared/api/orders';
import { answerOrder } from '@/shared/api/cart-session';

export async function GET(
  _request: Request,
  { params }: RouteContext<'/api/orders/[token]'>,
): Promise<Response> {
  const { token } = await params;

  return answerOrder(() => readOrder(token), 200);
}
```

Add `answerOrder` to `apps/web/src/shared/api/cart-session.ts`. It is `answer` with a success status and the error `details` passed through:

```ts
export const answerOrder = async <T>(
  work: () => Promise<T>,
  status: number,
): Promise<Response> => {
  try {
    return Response.json(await work(), { status, headers: NO_STORE });
  } catch (error) {
    if (error instanceof CartApiError) {
      return Response.json(
        { error: { code: error.code, message: error.message, details: error.details } },
        { status: error.status, headers: NO_STORE },
      );
    }

    return Response.json(
      { error: { code: 'SERVICE_UNAVAILABLE', message: 'the shop is unavailable' } },
      { status: 503, headers: NO_STORE },
    );
  }
};
```

- [x] **Step 5: Run it and watch it pass**

Run: `pnpm --filter @art-mento/web exec vitest run src/app/api/orders`
Expected: PASS, 3 tests. Then `pnpm --filter @art-mento/web test`, `pnpm --filter @art-mento/web type-check`, `pnpm --filter @art-mento/web lint`.

- [x] **Step 6: Commit**

```bash
git add apps/web/src/shared/api apps/web/src/app/api/orders
git commit -m "feat: proxy order placement"
```

---

## Task 11: The checkout form

**Files:**
- Create: `apps/web/src/features/checkout/model/store.ts`
- Create: `apps/web/src/features/checkout/ui/delivery-picker.tsx`, `order-summary.tsx`, `checkout-form.tsx`, `order-confirmation.tsx`
- Create: `apps/web/src/app/[locale]/(checkout)/checkout/page.tsx`, `apps/web/src/app/[locale]/(checkout)/order/[token]/page.tsx`
- Modify: `apps/web/eslint.config.mjs`, `apps/web/messages/uk.json`, `apps/web/messages/en.json`
- Test: `apps/web/src/features/checkout/ui/checkout-form.spec.tsx`

**Interfaces:**
- Consumes: `useCart` from `@/features/cart/model/store` — **not allowed**: a feature may not import another feature. The checkout page reads the cart server-side is also wrong, because the cart is per-session in Redis behind the proxy. So the cart summary is passed into `CheckoutForm` as a prop by the page, which may import both features.
- Produces: `useCheckout()` with `{ status, error, place }`, `status: 'idle' | 'placing' | 'failed'`

- [x] **Step 1: Add `checkout` to the boundary rule**

In `apps/web/eslint.config.mjs`, extend the array to `["admin", "cart", "catalog", "checkout", "product"]`. Without this the new feature is unguarded and could import `features/cart` unnoticed.

- [x] **Step 2: Add the message keys**

In both `messages/uk.json` and `messages/en.json`, add a `checkout` namespace. English:

```json
  "checkout": {
    "title": "Checkout",
    "name": "Name",
    "phone": "Phone",
    "email": "Email (optional)",
    "delivery": "Delivery",
    "address": "Branch or address",
    "subtotal": "Subtotal",
    "shipping": "Delivery",
    "total": "Total",
    "place": "Place order",
    "placing": "Placing…",
    "empty": "Your cart is empty.",
    "priceChanged": "A price changed while you were filling this in. Check the new total and confirm again.",
    "stockShort": "Someone bought the last one. Change the quantity in your cart.",
    "failed": "The order could not be placed. Try again.",
    "orderNumber": "Order",
    "awaitingPayment": "Awaiting payment.",
    "cancelled": "This order was cancelled because it was not paid in time.",
    "thanks": "Thank you. We will call to confirm."
  }
```

Ukrainian, same keys: `Оформлення`, `Ім'я`, `Телефон`, `Email (необов'язково)`, `Доставка`, `Відділення або адреса`, `Разом`, `Доставка`, `До сплати`, `Замовити`, `Оформлюємо…`, `Ваш кошик порожній.`, `Ціна змінилася, поки ви заповнювали форму. Перевірте нову суму та підтвердіть ще раз.`, `Останній екземпляр щойно купили. Змініть кількість у кошику.`, `Не вдалося оформити замовлення. Спробуйте ще раз.`, `Замовлення`, `Очікує оплати.`, `Замовлення скасовано, бо не було оплачене вчасно.`, `Дякуємо. Ми зателефонуємо для підтвердження.`

- [x] **Step 3: Write the failing form test**

`apps/web/src/features/checkout/ui/checkout-form.spec.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CartView } from '@art-mento/shared-types';
import messages from '../../../../messages/en.json';
import { CheckoutForm } from './checkout-form';

const view: CartView = {
  lines: [
    {
      sku: 'AM-1',
      slug: 'diamond-ring',
      name: { uk: 'Каблучка', en: 'Ring' },
      image: null,
      metalColor: 'white',
      size: '16',
      quantity: 1,
      unitPriceUah: 4599000,
      lineTotalUah: 4599000,
      addedPriceUah: 4599000,
      priceChanged: false,
      availability: 'in-stock',
      available: 3,
    },
  ],
  itemCount: 1,
  subtotalUah: 4599000,
  currency: 'UAH',
  issues: [],
  checkoutReady: true,
  updatedAt: '2026-08-23T10:00:00.000Z',
};

const renderForm = (over: Partial<CartView> = {}) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <CheckoutForm cart={{ ...view, ...over }} locale="en" />
    </NextIntlClientProvider>,
  );

describe('CheckoutForm', () => {
  beforeEach(() => {
    global.fetch = (() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            order: { orderNumber: 'AM-2026-0001' },
            confirmationToken: 'b1c2d3e4-f5a6-7890-b1c2-d3e4f5a67890',
          }),
          { status: 201 },
        ),
      )) as unknown as typeof fetch;
  });

  it('adds the delivery price to the total the buyer confirms', () => {
    renderForm();

    expect(screen.getByText('₴46,070')).toBeDefined();
  });

  it('refuses to submit without a phone', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(messages.checkout.name), 'Оксана');
    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(screen.getByLabelText(messages.checkout.phone)).toBeInvalid();
  });

  it('sends the total it displayed, so the server can refuse a stale one', async () => {
    const calls: string[] = [];
    global.fetch = ((_url: string, init: RequestInit) => {
      calls.push(init.body as string);

      return Promise.resolve(
        new Response(
          JSON.stringify({ order: { orderNumber: 'AM-2026-0001' }, confirmationToken: 'b1c2' }),
          { status: 201 },
        ),
      );
    }) as unknown as typeof fetch;

    renderForm();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(messages.checkout.name), 'Оксана Левченко');
    await user.type(screen.getByLabelText(messages.checkout.phone), '+380671234567');
    await user.type(screen.getByLabelText(messages.checkout.address), 'Київ, відділення 1');
    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(JSON.parse(calls[0]) as { expectedTotalUah: number }).toMatchObject({
      expectedTotalUah: 4607000,
    });
  });

  it('re-renders in place when the price changed, keeping what was typed', async () => {
    global.fetch = (() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: {
              code: 'PRICE_CHANGED',
              message: 'changed',
              details: {
                lines: [{ sku: 'AM-1', wasUah: 4599000, nowUah: 4699000 }],
                actualTotalUah: 4707000,
              },
            },
          }),
          { status: 409 },
        ),
      )) as unknown as typeof fetch;

    renderForm();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(messages.checkout.name), 'Оксана Левченко');
    await user.type(screen.getByLabelText(messages.checkout.phone), '+380671234567');
    await user.type(screen.getByLabelText(messages.checkout.address), 'Київ, відділення 1');
    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(screen.getByText(messages.checkout.priceChanged)).toBeDefined();
    expect(screen.getByLabelText(messages.checkout.name)).toHaveValue('Оксана Левченко');
    expect(screen.getByText('₴47,070')).toBeDefined();
  });

  it('says so when there is nothing to order', () => {
    renderForm({ lines: [], itemCount: 0, subtotalUah: 0, checkoutReady: false });

    expect(screen.getByText(messages.checkout.empty)).toBeDefined();
    expect(screen.getByRole('button', { name: messages.checkout.place })).toBeDisabled();
  });
});
```

- [x] **Step 4: Run it and watch it fail**

Run: `pnpm --filter @art-mento/web exec vitest run src/features/checkout`
Expected: FAIL, cannot find `./checkout-form`.

- [x] **Step 5: Write the store**

`apps/web/src/features/checkout/model/store.ts`:

```ts
'use client';

import { create } from 'zustand';
import type { PlaceOrderInput, PlacedOrder, PriceChangedLine } from '@art-mento/shared-types';

type CheckoutStatus = 'idle' | 'placing' | 'failed';

interface CheckoutFailure {
  code: string;
  lines: PriceChangedLine[];
  actualTotalUah: number | null;
}

interface CheckoutState {
  status: CheckoutStatus;
  failure: CheckoutFailure | null;
  place: (input: PlaceOrderInput) => Promise<PlacedOrder | null>;
}

export const useCheckout = create<CheckoutState>((set) => ({
  status: 'idle',
  failure: null,
  place: async (input) => {
    set({ status: 'placing', failure: null });

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });

      const payload = (await response.json()) as PlacedOrder & {
        error?: {
          code?: string;
          details?: { lines?: PriceChangedLine[]; actualTotalUah?: number };
        };
      };

      if (!response.ok) {
        set({
          status: 'failed',
          failure: {
            code: payload.error?.code ?? 'INTERNAL',
            lines: payload.error?.details?.lines ?? [],
            actualTotalUah: payload.error?.details?.actualTotalUah ?? null,
          },
        });

        return null;
      }

      set({ status: 'idle', failure: null });

      return payload;
    } catch {
      set({
        status: 'failed',
        failure: { code: 'SERVICE_UNAVAILABLE', lines: [], actualTotalUah: null },
      });

      return null;
    }
  },
}));
```

- [x] **Step 6: Write the components and the pages**

`delivery-picker.tsx` is `'use client'`, takes `{ value, onChange }`, and renders one radio per key of `DELIVERY_METHODS` labelled from `checkout.delivery` plus `formatUah(priceUah, locale)`.

`order-summary.tsx` is presentational: it takes `{ lines, subtotalUah, shippingUah, totalUah, locale }` and renders each line's name, quantity and `formatUah(lineTotalUah, locale)`, then the three totals from `checkout.subtotal`, `checkout.shipping` and `checkout.total`. It computes nothing — every figure arrives as a prop.

`checkout-form.tsx` is `'use client'` and takes `{ cart, locale }`. It holds the form fields in local state, mints one `idempotencyKey` with `crypto.randomUUID()` when it mounts and keeps it across retries, derives `shippingUah` from the selected method, and displays `subtotalUah + shippingUah` — overriding the subtotal with `failure.actualTotalUah` when one is present, which is what makes a `PRICE_CHANGED` render in place. Submitting calls `useCheckout().place(...)` and, on success, navigates to `/{locale}/order/{confirmationToken}` with `router.push`. It renders `checkout.priceChanged` when `failure.code === 'PRICE_CHANGED'`, `checkout.stockShort` for `STOCK_INSUFFICIENT`, and `checkout.failed` otherwise. Name, phone and address are `required` inputs with `<label htmlFor>`; phone carries `pattern="\+380[0-9]{9}"`. The submit button is disabled when the cart has no lines or `status === 'placing'`.

`order-confirmation.tsx` is presentational: it takes `{ order, locale }` and renders `checkout.orderNumber` with the number, the same `order-summary`, and one line of status — `checkout.awaitingPayment` while `pending`, `checkout.cancelled` when `cancelled`, `checkout.thanks` otherwise.

`app/[locale]/(checkout)/checkout/page.tsx` is a server component. It reads the cart through `readCart` from `@/shared/api/cart` using the session from `existingSession()`, and renders `<CheckoutForm cart={cart} locale={locale} />`. A route may import a feature, which is how the form gets the cart without `features/checkout` importing `features/cart`. With no session it renders the same form with an empty cart, so the page never crashes for a first-time visitor.

`app/[locale]/(checkout)/order/[token]/page.tsx` is a server component. It awaits `params`, calls `readOrder(token)`, calls `notFound()` when that throws a 404, and renders `<OrderConfirmation order={order} locale={locale} />`.

- [x] **Step 7: Run every web test**

Run: `pnpm --filter @art-mento/web test`
Expected: PASS, including the i18n guard, which fails if either locale is missing a `checkout` key. Then `pnpm --filter @art-mento/web type-check` and `pnpm --filter @art-mento/web lint`.

- [x] **Step 8: Commit**

```bash
git add apps/web
git commit -m "feat: add a checkout form and a confirmation page"
```

---

## Task 12: Verify by hand, then document

**Files:**
- Modify: `docs/backend-architecture.md`, `docs/system-design.md`

- [x] **Step 1: Run the whole thing**

```bash
docker compose up -d
pnpm --filter @art-mento/api migration:run
pnpm --filter @art-mento/api seed:content
pnpm --filter @art-mento/api build
```

Start the API on 4200 and the web app on 3200, passing `PORT` explicitly on both and `API_URL=http://localhost:4200/api` to the web app. Ports 3000 and 4000 belong to another project. Then check by hand:

1. Add a ring, open `/uk/checkout`. The summary shows the line, the delivery price and a total that is their sum.
2. Place the order. You land on the confirmation page, it shows an `AM-YYYY-NNNN` number and says the order awaits payment.
3. `SELECT reserved_count FROM inventory.stock_item WHERE sku = …` — it went up by the quantity ordered, and `stock_count` did not move.
4. The cart is empty, and the header count is zero.
5. Submit the same form twice (use the browser's back button and click again). One order exists, not two.
6. Edit the price in `/admin`, publish, then place an order from a cart priced before the edit. The form says the price changed, shows the new total, keeps what you typed, and succeeds when you confirm again.
7. `UPDATE orders."order" SET reserved_until = now() - interval '1 minute'` on a pending order, wait for the sweep, and watch `reserved_count` fall back and the order read as cancelled.

- [x] **Step 2: Paste the evidence into the task notes**

A green run, not an assumption: paste the order number, the two `reserved_count` readings, the price-changed state, and the sweep's log line.

- [x] **Step 3: Update the docs**

`docs/backend-architecture.md`: mark `POST /orders` as built in the API surface table, and add `GET /orders/by-token/:token`. Note in the context map that `orders` owns placement and the audit trail, and that payment arrives in the next slice.

`docs/system-design.md`: in the checkout flow, replace the wording that assumes a payment step with what is true now — an order is placed and reserved, and it waits. Say that the reservation sweep is built and runs every minute.

- [x] **Step 4: Commit**

```bash
git add docs
git commit -m "docs: record order placement and the sweep"
```

---

## Self-Review

**Spec coverage:** §1 one transaction → Task 8 · §1 read the cart server-side → Task 8 · §2 schema → Task 2 · §2 reservation table and counter → Tasks 2, 3 · §2 snapshot fields → Task 4 · §2 `snapshotLines` → Task 5 · §3 contracts and delivery constants → Task 1 · §3 `confirmationToken` returned once → Task 8 · §4 prices confirmed → Task 8 · §4 re-render in place → Task 11 · §4 sorted locks → Task 3 · §4 made-to-order reserves nothing → Task 3 · §4 idempotency → Tasks 7, 8 · §4 cart cleared → Task 8 · §4 fifteen minutes → Tasks 1, 8, 9 · §4 order numbers do not authorise → Tasks 2, 8 · §4 personal data in `orders` only → Task 2 · §5 files → Tasks 1–11 · §6 errors → Tasks 3, 8, 10 · §7 testing → every task · §8 out of scope → untouched.

Payment, the LiqPay adapter, the webhook inbox and `orders.processed_event` are plan 2 and appear nowhere here, by design. `Order.pay` exists in Task 6 because the transition whitelist is what makes paying safe; plan 2 calls it and adds nothing to the aggregate.

**Placeholders:** none. Task 11's four components are described rather than written out, which is the one place this plan trades code for prose — they are presentational, the test pins the behaviour that matters, and the existing `cart-line.tsx` and `cart-drawer.tsx` are the pattern to copy.

**Type consistency:** `SnapshotLine` is defined in Task 4 and extended in Task 5. `ReservationLine` is defined in Task 3 and used in Task 8. `OrderProps`, `PlaceOrderProps` and `OrderTransition` are defined in Task 6 and consumed in Task 7. `OrderRepository` keeps one signature across Tasks 7, 8 and 9. `PlacedOrder` and `OrderView` are defined in Task 1 and returned unchanged in Tasks 8, 10 and 11. `PriceChangedLine` is declared in Task 1 for the client and re-declared in Task 8's error for the server, because `apps/api` must not import a web type and both edges need the shape — that duplication is deliberate.

**Known wrinkles, flagged rather than hidden:**
- Task 11's `Interfaces` block records a trap: `features/checkout` may not import `features/cart`, so the page passes the cart down as a prop. Adding `checkout` to the eslint `FEATURES` array in Step 1 is what makes that rule real.
- `CartApiError` gains a fourth constructor parameter in Task 10. It is additive, and the three existing call sites keep working untouched.
- Task 2's e2e asserts an exact column list. It will fail loudly the day someone adds a column without updating it, which is the point.

---

## Verification, 2026-08-23

Run against the dev stack: Postgres 5434, Redis 6380, API on 4200 (`node dist/main`), web on 3200 (`next dev`, `API_URL=http://localhost:4200/api`).

Automated:

```
api unit      Test Suites: 2 passed        Tests: 15 passed
api e2e       Test Suites: 19 passed       Tests: 189 passed
web           Test Files:  32 passed       Tests: 223 passed
contracts     Test Suites: 6 passed        Tests: 64 passed
tsc --noEmit  clean, api and web
lint          clean, api and web
```

By hand:

1. `/uk/checkout` shows the lines, `Доставка 80 ₴`, and `До сплати 106 300 ₴` — the sum of `Разом 106 220 ₴` and the delivery price.
2. Placing it lands on `/uk/order/05378215-3258-408c-872d-8e5333570324`, headed `Замовлення AM-2026-0003`, status line `Очікує оплати.`
3. Stock held, not spent:

```
AM-DTR-585-W16 | stock_count 6 | reserved_count 0   before
AM-DTR-585-W16 | stock_count 6 | reserved_count 2   after a quantity of 2
```

4. The cart reads empty and the header count is gone after a page load.
5. Same `idempotencyKey` twice: first `201`, second `200`, `SELECT count(*) FROM orders."order"` stays `1`.
6. Price moved from 5 311 000 to 5 411 000 between filling the form and submitting:

```
POST /api/orders expectedTotalUah=5319000 -> 409
  code=PRICE_CHANGED expected=5319000 actual=5419000
POST /api/orders expectedTotalUah=5419000 -> 201  AM-2026-0002, total 5419000
```

7. Sweep, after `reserved_until` was pushed into the past:

```
AM-2026-0001 | pending   | reserved_count 2   before
AM-2026-0001 | cancelled | reserved_count 0   after ~20s
orders.order_event: pending -> cancelled, actor sweep, reason "reservation expired"
[ReleaseExpiredReservationsJob] released 1 expired reservations
```

`stock_count` never moved in either direction: a reservation holds stock, it does not spend it. Spending waits for payment.

Departures from the plan as written, all forced by the codebase:

- `test/published-product.fixture.ts`, `content-api.e2e-spec.ts` and `publish-product.e2e-spec.ts` truncated `inventory.stock_item` bare. Postgres refuses to truncate a table referenced by a foreign key even when the referencing table is empty, so all three now clear `inventory.reservation` first and cascade.
- Task 11's test used `@testing-library/jest-dom` matchers. That package is not installed and no other `.spec.tsx` uses it, so the assertions are `validity.valid`, `.value` and `hasAttribute('disabled')`. The spec also mocks `next/navigation`, without which `useRouter` throws outside an App Router context.
- `catalog-snapshot.e2e-spec.ts` closes its `TestingModule`; without that jest never exits.
- `orders-api.e2e-spec.ts` clears the sku's holds before the stock-shortage case, because the reservations left by earlier cases make `stock_count = 1` violate `chk_stock_reserved_within_stock`.
- Zod 4: `z.email()` and `z.uuid()` rather than the deprecated `z.string().email()` and `z.string().uuid()`, matching `cart.ts`.
- `DELIVERY_METHODS` needed a label per method, so both locales carry a `checkout.method.*` namespace.

Known wrinkle: after `router.push` to the confirmation page the header cart count still shows the pre-order number until the next full page load, because it is client state the push does not invalidate.
