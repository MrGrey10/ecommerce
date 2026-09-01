# Payment Rail Implementation Plan (2 of 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A pending order can be paid through LiqPay, and a signature-verified webhook is the only thing that turns its reservation into a decrement.

**Architecture:** A `PaymentGateway` port in the `orders` domain, a LiqPay adapter behind it, and a webhook inbox keyed on `(provider, event_id)`. `POST /webhooks/liqpay` verifies the signature before parsing, records the event, checks the amount against the order, calls `Order.pay`, commits the reservation through `inventory`, and writes outbox rows — one transaction. The hand-off the buyer's browser posts to LiqPay is a pure function of the order, so placement and every read of the confirmation page mint it again rather than store it.

**Tech Stack:** NestJS 11, TypeORM 0.3 migrations, PostgreSQL 16, `node:crypto` (SHA-1, base64), Zod contracts in `@art-mento/shared-types`, Next.js 16 App Router, Zustand, jest + supertest for API e2e, vitest for web.

**Spec:** `docs/superpowers/specs/2026-08-23-order-placement-design.md`

**Predecessor:** `docs/superpowers/plans/2026-08-23-01-order-placement.md`, complete. An order reaches `pending`, holds stock for fifteen minutes, and is cancelled by a sweep if nothing pays it.

## Global Constraints

- No comments in code, in any language or config file. The only exceptions are `#` section headers in `.env.example` and tool pragmas such as `// @ts-check`. Rationale goes in the commit message or `docs/*.md`.
- No AI attribution in commits or PR bodies: no `Co-Authored-By` for Claude or any tool, no "generated with" footer.
- Test first: write the failing test, run it, watch it fail, then implement.
- Run `pnpm --filter @art-mento/api exec tsc --noEmit` and `pnpm --filter @art-mento/web type-check` after every edit batch. Jest and vitest strip types; `tsc` does not.
- Migrations only. `synchronize` stays off everywhere, local included.
- Money is integer kopiyky. No floats anywhere near a price. Currency is `UAH`. LiqPay's decimal hryvnia string is built by integer division and remainder, and nothing outside the adapter sees hryvnias.
- A context is entered only through its `public-api.ts`. ESLint `no-restricted-imports` enforces it for `src/contexts/**`, and `src/system/**` may not import from `**/contexts/**`.
- In `apps/web`, a feature may not import another feature, and `src/shared/**` may not import `@/features/**` or `@/app/**`. Routes and layouts may import features.
- Every user-facing string needs a key in both `messages/uk.json` and `messages/en.json`; `src/i18n/messages.spec.ts` fails otherwise.
- Web tests: `.spec.ts` runs under node, `.spec.tsx` under jsdom. Vitest, never jest. `packages/shared-types` runs jest. `@testing-library/jest-dom` is not installed; assert on `validity.valid`, `.value`, `getAttribute` and `hasAttribute`.
- The webhook is the only thing that pays an order. A redirect back from LiqPay proves a browser came back, nothing more.
- The web app runs on a port you pass explicitly. Ports 3000 and 4000 belong to another project on this machine; use 3200 and 4200.

---

## File Structure

**Create — `packages/shared-types/src/orders/`**
- `payment.ts` — `LIQPAY_CHECKOUT_URL`, `paymentHandoffSchema`, `PaymentHandoff`
- `payment.spec.ts`

**Create — `apps/api/src/migrations/`**
- `1757000000000-CreatePaymentInbox.ts` — `orders.processed_event`

**Create — `apps/api/src/contexts/orders/`**
- `domain/ports/payment-gateway.port.ts` — `PaymentGateway`, `PaymentCheckout`, `VerifiedPayment`, `PAYMENT_GATEWAY`
- `domain/events/order-paid.event.ts`
- `domain/errors/payment-mismatch.error.ts`
- `infrastructure/adapters/liqpay/hryvnia.ts` and `hryvnia.spec.ts`
- `infrastructure/adapters/liqpay/liqpay-signature.ts` and `liqpay-signature.spec.ts`
- `infrastructure/adapters/liqpay/liqpay.gateway.ts` and `liqpay.gateway.spec.ts`
- `infrastructure/db/payment-inbox.ts`
- `application/commands/confirm-payment.handler.ts`
- `application/queries/payment-offer.ts`
- `api/liqpay-webhook.controller.ts`

**Create — `apps/api/test/`**
- `liqpay-webhook.e2e-spec.ts`

**Create — `apps/web/src/`**
- `features/checkout/ui/liqpay-handoff.tsx`
- `features/checkout/ui/order-confirmation.spec.tsx`

**Modify**
- `packages/shared-types/src/orders/orders.ts` — `PlacedOrder.payment`, `OrderByToken`
- `packages/shared-types/src/index.ts` — export `./orders/payment`
- `apps/api/src/contexts/orders/domain/entities/order.aggregate.ts` — `pay` raises `OrderPaidEvent`
- `apps/api/src/contexts/orders/application/queries/get-order-by-token.query.ts` — returns a read model
- `apps/api/src/contexts/orders/api/orders.controller.ts` — `by-token` answers `OrderByToken`
- `apps/api/src/contexts/orders/public-api.ts` — `findPlaced` carries the hand-off
- `apps/api/src/contexts/orders/orders.module.ts` — gateway, handler, controller, offer
- `apps/api/src/system/config/api-env.schema.ts` and its spec — `LIQPAY_*`, `API_PUBLIC_URL`
- `.env.example` — a `# Payments` section
- `apps/api/test/orders-schema.e2e-spec.ts`, `orders-api.e2e-spec.ts`
- `apps/web/src/shared/api/orders.ts`, `app/api/orders/route.spec.ts`
- `apps/web/src/app/[locale]/(checkout)/order/[token]/page.tsx`
- `apps/web/src/features/checkout/ui/order-confirmation.tsx`, `checkout-form.tsx`
- `apps/web/messages/uk.json`, `apps/web/messages/en.json`
- `docs/backend-architecture.md`, `docs/system-design.md`, `docs/superpowers/specs/2026-08-23-order-placement-design.md`

---

## Task 1: The hand-off contract

**Files:**
- Create: `packages/shared-types/src/orders/payment.ts`
- Test: `packages/shared-types/src/orders/payment.spec.ts`
- Modify: `packages/shared-types/src/orders/orders.ts`, `packages/shared-types/src/index.ts`

**Interfaces:**
- Consumes: nothing
- Produces: `LIQPAY_CHECKOUT_URL`, `paymentHandoffSchema`, type `PaymentHandoff`, `PlacedOrder.payment: PaymentHandoff | null`, `OrderByToken { order: OrderView; payment: PaymentHandoff | null }`

The spec writes `PlacedOrder.payment` as a bare `PaymentHandoff`. It is nullable here: a repeated idempotency key can return an order placed long enough ago that the sweep has already cancelled it, and there is nothing to pay. Task 10 corrects the spec.

- [ ] **Step 1: Write the failing test**

`packages/shared-types/src/orders/payment.spec.ts`:

```ts
import { LIQPAY_CHECKOUT_URL, paymentHandoffSchema } from './payment';

const handoff = (over: Record<string, unknown> = {}) => ({
  provider: 'liqpay',
  url: LIQPAY_CHECKOUT_URL,
  data: 'eyJ2ZXJzaW9uIjozfQ==',
  signature: '5ChGmZ0Lly6BiSauG0Lzn/R7Ew0=',
  ...over,
});

describe('paymentHandoffSchema', () => {
  it('accepts the hand-off the api mints', () => {
    expect(paymentHandoffSchema.parse(handoff())).toEqual(handoff());
  });

  it('refuses a provider we have no rail for', () => {
    expect(paymentHandoffSchema.safeParse(handoff({ provider: 'stripe' })).success).toBe(false);
  });

  it('refuses any url but LiqPay checkout, so a swapped host cannot collect a payment', () => {
    expect(
      paymentHandoffSchema.safeParse(handoff({ url: 'https://liqpay.example.com/api/3/checkout' }))
        .success,
    ).toBe(false);
  });

  it('refuses an empty signature', () => {
    expect(paymentHandoffSchema.safeParse(handoff({ signature: '' })).success).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @art-mento/shared-types test -- payment`
Expected: FAIL, `Cannot find module './payment'`

- [ ] **Step 3: Write the contract**

`packages/shared-types/src/orders/payment.ts`:

```ts
import { z } from 'zod';

export const LIQPAY_CHECKOUT_URL = 'https://www.liqpay.ua/api/3/checkout';

export const paymentHandoffSchema = z.object({
  provider: z.literal('liqpay'),
  url: z.literal(LIQPAY_CHECKOUT_URL),
  data: z.string().min(1),
  signature: z.string().min(1),
});

export type PaymentHandoff = z.infer<typeof paymentHandoffSchema>;
```

- [ ] **Step 4: Widen the order contracts**

In `packages/shared-types/src/orders/orders.ts`, add the import beside the existing ones:

```ts
import type { PaymentHandoff } from './payment';
```

and replace `PlacedOrder` with:

```ts
export interface PlacedOrder {
  order: OrderView;
  confirmationToken: string;
  payment: PaymentHandoff | null;
}

export interface OrderByToken {
  order: OrderView;
  payment: PaymentHandoff | null;
}
```

In `packages/shared-types/src/index.ts`, add below the existing orders export:

```ts
export * from './orders/payment';
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm --filter @art-mento/shared-types test`
Expected: PASS, the four new cases included

- [ ] **Step 6: Commit**

```bash
git add packages/shared-types
git commit -m "feat: add the payment hand-off contract"
```

---

## Task 2: The webhook inbox table

**Files:**
- Create: `apps/api/src/migrations/1757000000000-CreatePaymentInbox.ts`
- Test: `apps/api/test/orders-schema.e2e-spec.ts`

**Interfaces:**
- Consumes: `orders."order"` from the first plan's migration
- Produces: table `orders.processed_event` with columns `id`, `provider`, `event_id`, `order_id`, `status`, `amount_uah`, `payload`, `received_at`; indexes `uq_processed_event` and `idx_processed_event_order`

- [ ] **Step 1: Write the failing test**

Append inside the existing `describe('orders schema', ...)` in `apps/api/test/orders-schema.e2e-spec.ts`:

```ts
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

    expect(await indexes('orders', 'processed_event')).toContain('uq_processed_event');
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @art-mento/api test:e2e -- orders-schema`
Expected: FAIL, the column list comes back `[]` because the table does not exist

- [ ] **Step 3: Write the migration**

`apps/api/src/migrations/1757000000000-CreatePaymentInbox.ts`:

```ts
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePaymentInbox1757000000000 implements MigrationInterface {
  name = 'CreatePaymentInbox1757000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "orders"."processed_event" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "provider" varchar(16) NOT NULL,
        "event_id" varchar(128) NOT NULL,
        "order_id" uuid REFERENCES "orders"."order" ("id") ON DELETE CASCADE,
        "status" varchar(32) NOT NULL,
        "amount_uah" int NOT NULL,
        "payload" jsonb NOT NULL,
        "received_at" timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_processed_event" ON "orders"."processed_event" ("provider", "event_id")`,
    );

    await queryRunner.query(
      `CREATE INDEX "idx_processed_event_order" ON "orders"."processed_event" ("order_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "orders"."processed_event"`);
  }
}
```

`order_id` is nullable on purpose: a callback naming an order that does not exist is still worth recording before it is refused.

- [ ] **Step 4: Run the migration against the dev database**

Run: `pnpm --filter @art-mento/api migration:run`
Expected: `Migration CreatePaymentInbox1757000000000 has been executed successfully.`

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm --filter @art-mento/api test:e2e -- orders-schema`
Expected: PASS. `test:e2e` migrates `artmento_test` itself before running.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/migrations apps/api/test/orders-schema.e2e-spec.ts
git commit -m "feat: add the payment webhook inbox"
```

---

## Task 3: Kopiyky across the provider boundary

**Files:**
- Create: `apps/api/src/contexts/orders/infrastructure/adapters/liqpay/hryvnia.ts`
- Test: `apps/api/src/contexts/orders/infrastructure/adapters/liqpay/hryvnia.spec.ts`

**Interfaces:**
- Consumes: nothing
- Produces: `toHryvnia(kopiyky: number): string`, `toKopiyky(hryvnia: string | number): number`

- [ ] **Step 1: Write the failing test**

`apps/api/src/contexts/orders/infrastructure/adapters/liqpay/hryvnia.spec.ts`:

```ts
import { toHryvnia, toKopiyky } from './hryvnia';

describe('toHryvnia', () => {
  it('writes a whole sum with two decimals', () => {
    expect(toHryvnia(1063000)).toBe('10630.00');
  });

  it('pads a remainder under ten kopiyky, so five kopiyky is not five hryvnias', () => {
    expect(toHryvnia(5)).toBe('0.05');
  });

  it('writes one hryvnia and zero', () => {
    expect(toHryvnia(100)).toBe('1.00');
    expect(toHryvnia(0)).toBe('0.00');
  });

  it('refuses a fractional amount, because kopiyky are integers', () => {
    expect(() => toHryvnia(10.5)).toThrow();
  });
});

describe('toKopiyky', () => {
  it('reads back what it wrote', () => {
    expect(toKopiyky(toHryvnia(1063000))).toBe(1063000);
    expect(toKopiyky(toHryvnia(5))).toBe(5);
  });

  it('reads the number LiqPay sends in its callback', () => {
    expect(toKopiyky(10630.0)).toBe(1063000);
    expect(toKopiyky(0.05)).toBe(5);
  });

  it('refuses something that is not an amount', () => {
    expect(() => toKopiyky('ten hryvnias')).toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @art-mento/api test -- hryvnia`
Expected: FAIL, `Cannot find module './hryvnia'`

- [ ] **Step 3: Write the implementation**

`apps/api/src/contexts/orders/infrastructure/adapters/liqpay/hryvnia.ts`:

```ts
export const toHryvnia = (kopiyky: number): string => {
  if (!Number.isInteger(kopiyky) || kopiyky < 0) {
    throw new Error(`an amount must be non-negative integer kopiyky, got ${kopiyky}`);
  }

  const whole = Math.trunc(kopiyky / 100);
  const remainder = kopiyky % 100;

  return `${whole}.${String(remainder).padStart(2, '0')}`;
};

export const toKopiyky = (hryvnia: string | number): number => {
  const amount = typeof hryvnia === 'number' ? hryvnia : Number(hryvnia);

  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error(`an amount must be a non-negative number, got ${String(hryvnia)}`);
  }

  return Math.round(amount * 100);
};
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm --filter @art-mento/api test -- hryvnia`
Expected: PASS, 7 tests

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/contexts/orders/infrastructure/adapters/liqpay
git commit -m "feat: format kopiyky as hryvnias for liqpay"
```

---

## Task 4: The LiqPay signature

**Files:**
- Create: `apps/api/src/contexts/orders/infrastructure/adapters/liqpay/liqpay-signature.ts`
- Test: `apps/api/src/contexts/orders/infrastructure/adapters/liqpay/liqpay-signature.spec.ts`

**Interfaces:**
- Consumes: nothing
- Produces: `signPayload(privateKey: string, data: string): string`, `matchesSignature(expected: string, given: string): boolean`, `encodePayload(payload: Record<string, unknown>): string`, `decodePayload(data: string): unknown`

- [ ] **Step 1: Write the failing test**

`apps/api/src/contexts/orders/infrastructure/adapters/liqpay/liqpay-signature.spec.ts`:

```ts
import {
  decodePayload,
  encodePayload,
  matchesSignature,
  signPayload,
} from './liqpay-signature';

describe('signPayload', () => {
  it('is base64 of sha1 over the private key wrapped around the data', () => {
    expect(signPayload('private', 'data')).toBe('+oP3tDcYk+HijfJ9h4iW1n6Qr60=');
  });

  it('changes when a single byte of the data changes', () => {
    const key = 'sandbox_private_key_9f1d2c3b';

    expect(signPayload(key, 'eyJ2ZXJzaW9uIjozfQ==')).not.toBe(
      signPayload(key, 'eyJ2ZXJzaW9uIjo0fQ=='),
    );
  });
});

describe('matchesSignature', () => {
  it('accepts an identical signature', () => {
    expect(matchesSignature('+oP3tDcYk+HijfJ9h4iW1n6Qr60=', '+oP3tDcYk+HijfJ9h4iW1n6Qr60=')).toBe(
      true,
    );
  });

  it('refuses a different signature, and one of another length', () => {
    expect(matchesSignature('+oP3tDcYk+HijfJ9h4iW1n6Qr60=', 'AAAAAAAAAAAAAAAAAAAAAAAAAAA=')).toBe(
      false,
    );
    expect(matchesSignature('+oP3tDcYk+HijfJ9h4iW1n6Qr60=', 'short')).toBe(false);
  });
});

describe('encodePayload and decodePayload', () => {
  it('carries a payload through base64 unchanged', () => {
    const payload = { version: 3, order_id: 'a2f9', amount: '10630.00' };

    expect(decodePayload(encodePayload(payload))).toEqual(payload);
  });

  it('refuses data that is not base64 json', () => {
    expect(() => decodePayload('not base64 json')).toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @art-mento/api test -- liqpay-signature`
Expected: FAIL, `Cannot find module './liqpay-signature'`

- [ ] **Step 3: Write the implementation**

`apps/api/src/contexts/orders/infrastructure/adapters/liqpay/liqpay-signature.ts`:

```ts
import { createHash, timingSafeEqual } from 'node:crypto';

export const signPayload = (privateKey: string, data: string): string =>
  createHash('sha1')
    .update(`${privateKey}${data}${privateKey}`, 'utf8')
    .digest('base64');

export const matchesSignature = (expected: string, given: string): boolean => {
  const left = Buffer.from(expected, 'utf8');
  const right = Buffer.from(given, 'utf8');

  return left.length === right.length && timingSafeEqual(left, right);
};

export const encodePayload = (payload: Record<string, unknown>): string =>
  Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');

export const decodePayload = (data: string): unknown =>
  JSON.parse(Buffer.from(data, 'base64').toString('utf8')) as unknown;
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm --filter @art-mento/api test -- liqpay-signature`
Expected: PASS, 6 tests

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/contexts/orders/infrastructure/adapters/liqpay
git commit -m "feat: sign and verify liqpay payloads"
```

---

## Task 5: The gateway port and its LiqPay adapter

**Files:**
- Create: `apps/api/src/contexts/orders/domain/ports/payment-gateway.port.ts`
- Create: `apps/api/src/contexts/orders/infrastructure/adapters/liqpay/liqpay.gateway.ts`
- Test: `apps/api/src/contexts/orders/infrastructure/adapters/liqpay/liqpay.gateway.spec.ts`
- Modify: `apps/api/src/system/config/api-env.schema.ts`, `apps/api/src/system/config/api-env.schema.spec.ts`, `.env.example`

**Interfaces:**
- Consumes: `toHryvnia`, `toKopiyky` (Task 3); `signPayload`, `matchesSignature`, `encodePayload`, `decodePayload` (Task 4); `LIQPAY_CHECKOUT_URL`, `PaymentHandoff` (Task 1); `ValidationFailedError` from `src/system/errors`
- Produces:

```ts
interface PaymentCheckout {
  orderId: string;
  orderNumber: string;
  totalUah: number;
  confirmationToken: string;
}

interface VerifiedPayment {
  eventId: string;
  orderId: string;
  reference: string;
  paid: boolean;
  providerStatus: string;
  amountUah: number;
  currency: string;
  payload: Record<string, unknown>;
}

interface PaymentGateway {
  readonly provider: string;
  checkout(order: PaymentCheckout): PaymentHandoff;
  verify(body: { data?: unknown; signature?: unknown }): VerifiedPayment;
}

const PAYMENT_GATEWAY: unique symbol;
```

- [ ] **Step 1: Write the failing test**

`apps/api/src/contexts/orders/infrastructure/adapters/liqpay/liqpay.gateway.spec.ts`:

```ts
import type { ConfigService } from '@nestjs/config';
import { LIQPAY_CHECKOUT_URL } from '@art-mento/shared-types';
import { ValidationFailedError } from '../../../../../system/errors/validation-failed.error';
import { LiqPayGateway } from './liqpay.gateway';
import { decodePayload, encodePayload, signPayload } from './liqpay-signature';

const VALUES: Record<string, string> = {
  LIQPAY_PUBLIC_KEY: 'sandbox_i1234567890',
  LIQPAY_PRIVATE_KEY: 'sandbox_private_key_9f1d2c3b',
  LIQPAY_SANDBOX: 'true',
  WEB_URL: 'http://localhost:3200',
  API_PUBLIC_URL: 'https://tunnel.test',
};

const config = (over: Record<string, string> = {}): ConfigService => {
  const values = { ...VALUES, ...over };

  return {
    get: (key: string) => values[key],
    getOrThrow: (key: string) => {
      if (values[key] === undefined) {
        throw new Error(`${key} is missing`);
      }

      return values[key];
    },
  } as unknown as ConfigService;
};

const order = {
  orderId: 'f4f1b7f4-2c2f-4a2e-8f1a-2b8f9c7d1e21',
  orderNumber: 'AM-2026-0007',
  totalUah: 1063000,
  confirmationToken: '05378215-3258-408c-872d-8e5333570324',
};

const callback = (over: Record<string, unknown> = {}) => {
  const data = encodePayload({
    payment_id: 2109876543,
    status: 'sandbox',
    order_id: order.orderId,
    amount: 10630.0,
    currency: 'UAH',
    ...over,
  });

  return { data, signature: signPayload(VALUES.LIQPAY_PRIVATE_KEY, data) };
};

describe('LiqPayGateway.checkout', () => {
  it('mints a hand-off the buyer can post to LiqPay', () => {
    const handoff = new LiqPayGateway(config()).checkout(order);
    const payload = decodePayload(handoff.data) as Record<string, unknown>;

    expect(handoff.provider).toBe('liqpay');
    expect(handoff.url).toBe(LIQPAY_CHECKOUT_URL);
    expect(handoff.signature).toBe(signPayload(VALUES.LIQPAY_PRIVATE_KEY, handoff.data));
    expect(payload).toMatchObject({
      version: 3,
      action: 'pay',
      amount: '10630.00',
      currency: 'UAH',
      order_id: order.orderId,
      public_key: VALUES.LIQPAY_PUBLIC_KEY,
    });
  });

  it('names the order by its uuid and never by its number, which is guessable', () => {
    const handoff = new LiqPayGateway(config()).checkout(order);

    expect(handoff.data).not.toContain(Buffer.from('AM-2026-0007').toString('base64'));
    expect(JSON.stringify(decodePayload(handoff.data))).not.toContain('"order_id":"AM-2026-0007"');
  });

  it('sends the buyer back to the confirmation page and the webhook to the public api', () => {
    const payload = decodePayload(new LiqPayGateway(config()).checkout(order).data) as Record<
      string,
      string
    >;

    expect(payload.result_url).toBe(
      `http://localhost:3200/uk/order/${order.confirmationToken}?from=liqpay`,
    );
    expect(payload.server_url).toBe('https://tunnel.test/api/webhooks/liqpay');
  });

  it('marks the payload sandbox only while the sandbox flag is on', () => {
    const on = decodePayload(new LiqPayGateway(config()).checkout(order).data) as Record<
      string,
      unknown
    >;
    const off = decodePayload(
      new LiqPayGateway(config({ LIQPAY_SANDBOX: 'false' })).checkout(order).data,
    ) as Record<string, unknown>;

    expect(on.sandbox).toBe('1');
    expect(off.sandbox).toBeUndefined();
  });
});

describe('LiqPayGateway.verify', () => {
  it('accepts a callback it can prove LiqPay signed', () => {
    const verified = new LiqPayGateway(config()).verify(callback());

    expect(verified.paid).toBe(true);
    expect(verified.orderId).toBe(order.orderId);
    expect(verified.reference).toBe('2109876543');
    expect(verified.amountUah).toBe(1063000);
    expect(verified.currency).toBe('UAH');
  });

  it('keys the event on the payment and its status together, so a reversal is not a duplicate', () => {
    const gateway = new LiqPayGateway(config());

    expect(gateway.verify(callback({ status: 'success' })).eventId).toBe('2109876543:success');
    expect(gateway.verify(callback({ status: 'reversed' })).eventId).toBe('2109876543:reversed');
  });

  it('reads a failure as unpaid rather than refusing it', () => {
    const verified = new LiqPayGateway(config()).verify(callback({ status: 'failure' }));

    expect(verified.paid).toBe(false);
    expect(verified.providerStatus).toBe('failure');
  });

  it('refuses a forged signature', () => {
    const forged = { ...callback(), signature: 'AAAAAAAAAAAAAAAAAAAAAAAAAAA=' };

    expect(() => new LiqPayGateway(config()).verify(forged)).toThrow(ValidationFailedError);
  });

  it('refuses a body with no data at all', () => {
    expect(() => new LiqPayGateway(config()).verify({})).toThrow(ValidationFailedError);
  });

  it('refuses data that is signed but not readable', () => {
    const data = 'not base64 json';

    expect(() =>
      new LiqPayGateway(config()).verify({
        data,
        signature: signPayload(VALUES.LIQPAY_PRIVATE_KEY, data),
      }),
    ).toThrow(ValidationFailedError);
  });

  it('refuses a callback that names no order', () => {
    expect(() => new LiqPayGateway(config()).verify(callback({ order_id: 'not-a-uuid' }))).toThrow(
      ValidationFailedError,
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @art-mento/api test -- liqpay.gateway`
Expected: FAIL, `Cannot find module './liqpay.gateway'`

- [ ] **Step 3: Write the port**

`apps/api/src/contexts/orders/domain/ports/payment-gateway.port.ts`:

```ts
import type { PaymentHandoff } from '@art-mento/shared-types';

export interface PaymentCheckout {
  orderId: string;
  orderNumber: string;
  totalUah: number;
  confirmationToken: string;
}

export interface VerifiedPayment {
  eventId: string;
  orderId: string;
  reference: string;
  paid: boolean;
  providerStatus: string;
  amountUah: number;
  currency: string;
  payload: Record<string, unknown>;
}

export interface PaymentGateway {
  readonly provider: string;
  checkout(order: PaymentCheckout): PaymentHandoff;
  verify(body: { data?: unknown; signature?: unknown }): VerifiedPayment;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');
```

- [ ] **Step 4: Write the adapter**

`apps/api/src/contexts/orders/infrastructure/adapters/liqpay/liqpay.gateway.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LIQPAY_CHECKOUT_URL, type PaymentHandoff } from '@art-mento/shared-types';
import { ValidationFailedError } from '../../../../../system/errors/validation-failed.error';
import type {
  PaymentCheckout,
  PaymentGateway,
  VerifiedPayment,
} from '../../../domain/ports/payment-gateway.port';
import { toHryvnia, toKopiyky } from './hryvnia';
import { decodePayload, encodePayload, matchesSignature, signPayload } from './liqpay-signature';

const PAID_STATUSES = new Set(['success', 'sandbox', 'wait_accept']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface LiqPayCallback {
  payment_id?: number | string;
  status?: string;
  order_id?: string;
  amount?: number | string;
  currency?: string;
}

const refuse = (path: string, message: string): never => {
  throw new ValidationFailedError([{ path, message }]);
};

@Injectable()
export class LiqPayGateway implements PaymentGateway {
  readonly provider = 'liqpay';

  constructor(private readonly config: ConfigService) {}

  checkout(order: PaymentCheckout): PaymentHandoff {
    const sandbox = this.config.get<string>('LIQPAY_SANDBOX') === 'true';
    const data = encodePayload({
      version: 3,
      public_key: this.config.getOrThrow<string>('LIQPAY_PUBLIC_KEY'),
      action: 'pay',
      amount: toHryvnia(order.totalUah),
      currency: 'UAH',
      description: `Art Mento ${order.orderNumber}`,
      order_id: order.orderId,
      result_url: `${this.config.getOrThrow<string>('WEB_URL')}/uk/order/${order.confirmationToken}?from=liqpay`,
      server_url: `${this.config.getOrThrow<string>('API_PUBLIC_URL')}/api/webhooks/liqpay`,
      ...(sandbox ? { sandbox: '1' } : {}),
    });

    return {
      provider: 'liqpay',
      url: LIQPAY_CHECKOUT_URL,
      data,
      signature: signPayload(this.config.getOrThrow<string>('LIQPAY_PRIVATE_KEY'), data),
    };
  }

  verify(body: { data?: unknown; signature?: unknown }): VerifiedPayment {
    const data = typeof body.data === 'string' ? body.data : '';
    const signature = typeof body.signature === 'string' ? body.signature : '';

    if (data === '' || signature === '') {
      refuse('data', 'a liqpay callback carries data and signature');
    }

    const expected = signPayload(this.config.getOrThrow<string>('LIQPAY_PRIVATE_KEY'), data);

    if (!matchesSignature(expected, signature)) {
      refuse('signature', 'the callback signature does not match the payload');
    }

    let callback: LiqPayCallback;

    try {
      callback = decodePayload(data) as LiqPayCallback;
    } catch {
      return refuse('data', 'the callback payload is not base64 json');
    }

    const orderId = String(callback.order_id ?? '');
    const reference = String(callback.payment_id ?? '');
    const providerStatus = String(callback.status ?? '');

    if (!UUID.test(orderId)) {
      refuse('order_id', 'the callback names no order of ours');
    }

    if (reference === '' || providerStatus === '') {
      refuse('payment_id', 'the callback carries no payment id or status');
    }

    return {
      eventId: `${reference}:${providerStatus}`,
      orderId,
      reference,
      paid: PAID_STATUSES.has(providerStatus),
      providerStatus,
      amountUah: toKopiyky(callback.amount ?? 0),
      currency: String(callback.currency ?? ''),
      payload: callback as unknown as Record<string, unknown>,
    };
  }
}
```

`wait_accept` does not count as paid. It reads as tempting at first — LiqPay has taken the money and is holding it for a shop that has not yet been verified — but the settlement between us and LiqPay is exactly what has not happened, so shipping against it would decrement stock against money not yet ours to collect. The status is recorded in the inbox and answered `200`; only `success` and `sandbox` pay the order. This also fixes LiqPay's normal two-stage notification, `wait_accept` then `success` for one payment: both reach the webhook as distinct events, and only the second calls `order.pay`, rather than the second being refused as an invalid transition while LiqPay retries.

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm --filter @art-mento/api test -- liqpay.gateway`
Expected: PASS, 11 tests

- [ ] **Step 6: Write the failing env test**

In `apps/api/src/system/config/api-env.schema.spec.ts`, add the LiqPay keys to `validEnv`:

```ts
  LIQPAY_PUBLIC_KEY: 'sandbox_i1234567890',
  LIQPAY_PRIVATE_KEY: 'sandbox_private_key_9f1d2c3b',
```

and append these cases to the `describe`:

```ts
  it('requires both liqpay keys, because a rail with one of them cannot sign', () => {
    const { LIQPAY_PRIVATE_KEY, ...withoutPrivate } = validEnv;

    expect(() => parseApiEnv(withoutPrivate)).toThrow(/LIQPAY_PRIVATE_KEY/);
  });

  it('defaults to the liqpay sandbox, so a local run cannot take real money', () => {
    expect(parseApiEnv(validEnv).LIQPAY_SANDBOX).toBe('true');
  });

  it('defaults the public api url to the local api', () => {
    expect(parseApiEnv(validEnv).API_PUBLIC_URL).toBe('http://localhost:4000');
  });

  it('keeps a tunnel url when one is given', () => {
    expect(parseApiEnv({ ...validEnv, API_PUBLIC_URL: 'https://tunnel.test' }).API_PUBLIC_URL).toBe(
      'https://tunnel.test',
    );
  });
```

- [ ] **Step 7: Run it to verify it fails**

Run: `pnpm --filter @art-mento/api test -- api-env`
Expected: FAIL, `LIQPAY_SANDBOX` is undefined and the missing-key case does not throw

- [ ] **Step 8: Widen the env schema**

In `apps/api/src/system/config/api-env.schema.ts`, add below the `PREVIEW_SECRET` line:

```ts
  LIQPAY_PUBLIC_KEY: z.string().min(1),
  LIQPAY_PRIVATE_KEY: z.string().min(1),
  LIQPAY_SANDBOX: z.enum(['true', 'false']).default('true'),
  API_PUBLIC_URL: z.string().url().default('http://localhost:4000'),
```

In `.env.example`, add after the `# Content editor / ISR` block:

```
# Payments (LiqPay sandbox keys from the merchant console)
LIQPAY_PUBLIC_KEY=
LIQPAY_PRIVATE_KEY=
LIQPAY_SANDBOX=true
API_PUBLIC_URL=http://localhost:4000
```

- [ ] **Step 9: Put your sandbox keys in `.env`**

Copy the same four keys into your own `.env` and fill the two secrets from the LiqPay merchant console. The API refuses to start without them, and `test:e2e` loads the same file.

- [ ] **Step 10: Run the tests and the type check**

Run: `pnpm --filter @art-mento/api test`
Expected: PASS, every suite

Run: `pnpm --filter @art-mento/api exec tsc --noEmit`
Expected: no output

- [ ] **Step 11: Commit**

```bash
git add apps/api/src/contexts/orders/domain/ports apps/api/src/contexts/orders/infrastructure/adapters/liqpay apps/api/src/system/config .env.example
git commit -m "feat: add the liqpay gateway behind a port"
```

---

## Task 6: An order that says it was paid

**Files:**
- Create: `apps/api/src/contexts/orders/domain/events/order-paid.event.ts`
- Modify: `apps/api/src/contexts/orders/domain/entities/order.aggregate.ts`
- Test: `apps/api/src/contexts/orders/domain/entities/order.aggregate.spec.ts`

**Interfaces:**
- Consumes: `AggregateRoot`, `newUuid` from `src/system/ddd`
- Produces: `OrderPaidEvent` with name `order.paid` and payload `{ orderId, orderNumber, totalUah, provider, reference }`; `Order.pay` raises it

- [ ] **Step 1: Write the failing test**

Append inside `describe('Order', ...)` in `apps/api/src/contexts/orders/domain/entities/order.aggregate.spec.ts`:

```ts
  it('raises order.paid with the reference an operator can look up', () => {
    const order = place();
    order.pullEvents();

    order.pay('2109876543', 'liqpay');
    const events = order.pullEvents();

    expect(events).toHaveLength(1);
    expect(events[0].name).toBe('order.paid');
    expect(events[0].payload).toMatchObject({
      orderNumber: 'AM-2026-0001',
      provider: 'liqpay',
      reference: '2109876543',
      totalUah: 9206000,
    });
  });

  it('raises nothing when a payment lands on an order the sweep already cancelled', () => {
    const order = place();
    order.cancel('reservation expired', 'sweep');
    order.pullEvents();

    expect(() => order.pay('2109876543', 'liqpay')).toThrow(InvalidTransitionError);
    expect(order.pullEvents()).toHaveLength(0);
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @art-mento/api test -- order.aggregate`
Expected: FAIL, `expect(received).toHaveLength(1)` receives 0 — `pay` raises nothing yet

- [ ] **Step 3: Write the event**

`apps/api/src/contexts/orders/domain/events/order-paid.event.ts`:

```ts
import { z } from 'zod';
import type { DomainEvent } from '../../../../system/ddd/aggregate-root';
import { newUuid } from '../../../../system/ddd/uuid';

export const orderPaidPayloadSchema = z.object({
  orderId: z.uuid(),
  orderNumber: z.string(),
  totalUah: z.number().int(),
  provider: z.string(),
  reference: z.string(),
});

export type OrderPaidPayload = z.infer<typeof orderPaidPayloadSchema>;

export class OrderPaidEvent implements DomainEvent<OrderPaidPayload> {
  readonly id = newUuid();
  readonly name = 'order.paid';
  readonly occurredAt = new Date();
  readonly payload: OrderPaidPayload;

  constructor(payload: OrderPaidPayload) {
    this.payload = orderPaidPayloadSchema.parse(payload);
  }
}
```

- [ ] **Step 4: Raise it from the aggregate**

In `apps/api/src/contexts/orders/domain/entities/order.aggregate.ts`, add the import:

```ts
import { OrderPaidEvent } from '../events/order-paid.event';
```

and replace `pay` with:

```ts
  pay(reference: string, provider: string): void {
    this.moveTo('paid', provider, null);
    this.props = {
      ...this.props,
      paymentProvider: provider,
      paymentReference: reference,
    };

    this.raise(
      new OrderPaidEvent({
        orderId: this.props.id,
        orderNumber: this.props.orderNumber,
        totalUah: this.props.totalUah,
        provider,
        reference,
      }),
    );
  }
```

`moveTo` runs first, so a refused transition throws before anything is raised.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm --filter @art-mento/api test -- order.aggregate`
Expected: PASS, the two new cases included

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/contexts/orders/domain
git commit -m "feat: raise order.paid when an order is paid"
```

---

## Task 7: The webhook is the truth

**Files:**
- Create: `apps/api/src/contexts/orders/infrastructure/db/payment-inbox.ts`
- Create: `apps/api/src/contexts/orders/domain/errors/payment-mismatch.error.ts`
- Create: `apps/api/src/contexts/orders/application/commands/confirm-payment.handler.ts`
- Create: `apps/api/src/contexts/orders/api/liqpay-webhook.controller.ts`
- Modify: `apps/api/src/contexts/orders/orders.module.ts`
- Test: `apps/api/test/liqpay-webhook.e2e-spec.ts`

**Interfaces:**
- Consumes: `PaymentGateway`, `PAYMENT_GATEWAY` (Task 5); `OrderPaidEvent` through `Order.pay` (Task 6); `orders.processed_event` (Task 2); `InventoryPublicApi.commit`, `OutboxService.add`, `ORDER_REPOSITORIES`
- Produces: `PaymentInbox.record(entry): Promise<boolean>`, `PaymentMismatchError`, `ConfirmPaymentHandler.execute(body): Promise<void>`, route `POST /api/webhooks/liqpay`

- [ ] **Step 1: Write the failing test**

`apps/api/test/liqpay-webhook.e2e-spec.ts`:

```ts
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { PlacedOrder } from '@art-mento/shared-types';
import { AppModule } from '../src/app.module';
import { DomainErrorFilter } from '../src/system/http/domain-error.filter';
import appDataSource from '../src/database/data-source';
import {
  encodePayload,
  signPayload,
} from '../src/contexts/orders/infrastructure/adapters/liqpay/liqpay-signature';
import { createContentFixtures, type ContentFixtures } from './published-product.fixture';

describe('liqpay webhook', () => {
  let app: INestApplication;
  let fixtures: ContentFixtures;
  let sku: string;
  let priceUah: number;

  const http = () => request(app.getHttpServer() as Server);

  const callback = (over: Record<string, unknown>) => {
    const data = encodePayload({
      payment_id: Math.floor(Math.random() * 1_000_000_000),
      status: 'success',
      currency: 'UAH',
      ...over,
    });

    return { data, signature: signPayload(process.env.LIQPAY_PRIVATE_KEY as string, data) };
  };

  const placeOrder = async (): Promise<{ id: string; token: string; totalUah: number }> => {
    const session = randomUUID();
    await http()
      .post('/api/cart/items')
      .set('x-cart-session', session)
      .send({ sku, quantity: 1 })
      .expect(200);

    const response = await http()
      .post('/api/orders')
      .set('x-cart-session', session)
      .send({
        customerName: 'Оксана Левченко',
        customerPhone: '+380671234567',
        deliveryMethod: 'nova-poshta-branch',
        deliveryAddress: 'Київ, відділення 123',
        expectedTotalUah: priceUah + 8000,
        idempotencyKey: randomUUID(),
      })
      .expect(201);

    const placed = response.body as PlacedOrder;
    const rows = await appDataSource.query<{ id: string }[]>(
      `SELECT id FROM orders."order" WHERE confirmation_token = $1`,
      [placed.confirmationToken],
    );

    return {
      id: rows[0].id,
      token: placed.confirmationToken,
      totalUah: placed.order.totalUah,
    };
  };

  const stock = async (): Promise<{ stock_count: number; reserved_count: number }> => {
    const rows = await appDataSource.query<
      { stock_count: number; reserved_count: number }[]
    >('SELECT stock_count, reserved_count FROM inventory.stock_item WHERE sku = $1', [sku]);

    return rows[0];
  };

  const statusOf = async (id: string): Promise<string> => {
    const rows = await appDataSource.query<{ status: string }[]>(
      'SELECT status FROM orders."order" WHERE id = $1',
      [id],
    );

    return rows[0].status;
  };

  const inboxCount = async (id: string): Promise<number> => {
    const rows = await appDataSource.query<{ count: string }[]>(
      'SELECT count(*) FROM orders.processed_event WHERE order_id = $1',
      [id],
    );

    return Number(rows[0].count);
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
    await appDataSource.query(
      'UPDATE inventory.stock_item SET stock_count = 20, reserved_count = 0 WHERE sku = $1',
      [sku],
    );
  });

  afterAll(async () => {
    await appDataSource.query('TRUNCATE orders."order" CASCADE');
    await appDataSource.query('TRUNCATE orders.order_number_seq');
    await appDataSource.query('TRUNCATE inventory.reservation');
    await fixtures.teardown();
    await app.close();
    await appDataSource.destroy();
  });

  it('pays the order and turns the hold into a decrement', async () => {
    const order = await placeOrder();
    const held = await stock();

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(callback({ order_id: order.id, amount: order.totalUah / 100 }))
      .expect(200);

    const settled = await stock();

    expect(await statusOf(order.id)).toBe('paid');
    expect(settled.stock_count).toBe(held.stock_count - 1);
    expect(settled.reserved_count).toBe(held.reserved_count - 1);

    const reservations = await appDataSource.query<{ count: string }[]>(
      'SELECT count(*) FROM inventory.reservation WHERE order_id = $1',
      [order.id],
    );
    expect(Number(reservations[0].count)).toBe(0);

    const moves = await appDataSource.query<{ to_status: string; actor: string }[]>(
      `SELECT to_status, actor FROM orders.order_event WHERE order_id = $1 ORDER BY created_at`,
      [order.id],
    );
    expect(moves.at(-1)).toMatchObject({ to_status: 'paid', actor: 'liqpay' });

    const paid = await appDataSource.query<{ payment_reference: string }[]>(
      'SELECT payment_reference FROM orders."order" WHERE id = $1',
      [order.id],
    );
    expect(paid[0].payment_reference).not.toBeNull();
  });

  it('does nothing the second time the same callback arrives', async () => {
    const order = await placeOrder();
    const body = callback({ order_id: order.id, amount: order.totalUah / 100 });

    await http().post('/api/webhooks/liqpay').type('form').send(body).expect(200);
    const afterFirst = await stock();

    await http().post('/api/webhooks/liqpay').type('form').send(body).expect(200);

    expect(await stock()).toEqual(afterFirst);
    expect(await inboxCount(order.id)).toBe(1);
  });

  it('refuses a forged signature and records nothing', async () => {
    const order = await placeOrder();
    const body = callback({ order_id: order.id, amount: order.totalUah / 100 });

    const response = await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send({ ...body, signature: 'AAAAAAAAAAAAAAAAAAAAAAAAAAA=' })
      .expect(400);

    expect((response.body as { error: { code: string } }).error.code).toBe('VALIDATION_FAILED');
    expect(await statusOf(order.id)).toBe('pending');
    expect(await inboxCount(order.id)).toBe(0);
  });

  it('refuses a signed callback that underpays', async () => {
    const order = await placeOrder();

    const response = await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(callback({ order_id: order.id, amount: 1 }))
      .expect(409);

    expect((response.body as { error: { code: string } }).error.code).toBe('CONFLICT');
    expect(await statusOf(order.id)).toBe('pending');
    expect(await inboxCount(order.id)).toBe(0);
  });

  it('records a failed payment and leaves the order pending', async () => {
    const order = await placeOrder();

    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(callback({ order_id: order.id, amount: order.totalUah / 100, status: 'failure' }))
      .expect(200);

    expect(await statusOf(order.id)).toBe('pending');
    expect(await inboxCount(order.id)).toBe(1);
  });

  it('refuses a payment for an order the sweep already cancelled', async () => {
    const order = await placeOrder();
    await appDataSource.query(
      `UPDATE orders."order" SET status = 'cancelled' WHERE id = $1`,
      [order.id],
    );

    const response = await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(callback({ order_id: order.id, amount: order.totalUah / 100 }))
      .expect(409);

    expect((response.body as { error: { code: string } }).error.code).toBe('CONFLICT');
    expect(await statusOf(order.id)).toBe('cancelled');
  });

  it('answers 404 for a callback naming an order that does not exist', async () => {
    await http()
      .post('/api/webhooks/liqpay')
      .type('form')
      .send(callback({ order_id: randomUUID(), amount: 100 }))
      .expect(404);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @art-mento/api test:e2e -- liqpay-webhook`
Expected: FAIL, every case answers `404` — the route does not exist

- [ ] **Step 3: Write the inbox**

`apps/api/src/contexts/orders/infrastructure/db/payment-inbox.ts`:

```ts
import type { EntityManager } from 'typeorm';

export interface InboxEntry {
  provider: string;
  eventId: string;
  orderId: string;
  status: string;
  amountUah: number;
  payload: Record<string, unknown>;
}

export class PaymentInbox {
  constructor(private readonly manager: EntityManager) {}

  async record(entry: InboxEntry): Promise<boolean> {
    const rows = await this.manager.query<{ id: string }[]>(
      `INSERT INTO orders.processed_event (provider, event_id, order_id, status, amount_uah, payload)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (provider, event_id) DO NOTHING
       RETURNING id`,
      [
        entry.provider,
        entry.eventId,
        entry.orderId,
        entry.status,
        entry.amountUah,
        JSON.stringify(entry.payload),
      ],
    );

    return rows.length > 0;
  }
}
```

- [ ] **Step 4: Write the mismatch error**

`apps/api/src/contexts/orders/domain/errors/payment-mismatch.error.ts`:

```ts
import { DomainError } from '../../../../system/errors/domain.error';

export class PaymentMismatchError extends DomainError {
  readonly code = 'CONFLICT';

  constructor(
    orderNumber: string,
    expectedUah: number,
    paidUah: number,
    currency: string,
  ) {
    super(`the payment for ${orderNumber} does not match what it costs`, {
      orderNumber,
      expectedUah,
      paidUah,
      currency,
    });
  }
}
```

- [ ] **Step 5: Write the handler**

`apps/api/src/contexts/orders/application/commands/confirm-payment.handler.ts`:

```ts
import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import { InventoryPublicApi } from '../../../inventory/public-api';
import { OutboxService } from '../../../../system/outbox/outbox.service';
import { InvalidTransitionError } from '../../domain/errors/invalid-transition.error';
import { OrderNotFoundError } from '../../domain/errors/order-not-found.error';
import { PaymentMismatchError } from '../../domain/errors/payment-mismatch.error';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../../domain/ports/payment-gateway.port';
import {
  ORDER_REPOSITORIES,
  type OrderRepositoryFactory,
} from '../../domain/repositories/order.repository';
import { PaymentInbox } from '../../infrastructure/db/payment-inbox';

@Injectable()
export class ConfirmPaymentHandler {
  private readonly logger = new Logger(ConfirmPaymentHandler.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ORDER_REPOSITORIES)
    private readonly repositories: OrderRepositoryFactory<EntityManager>,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}

  async execute(body: { data?: unknown; signature?: unknown }): Promise<void> {
    const payment = this.gateway.verify(body);

    await this.dataSource.transaction(async (manager) => {
      const repository = this.repositories.forScope(manager);
      const order = await repository.findById(payment.orderId);

      if (!order) {
        throw new OrderNotFoundError(payment.orderId);
      }

      const props = order.toProps();

      const fresh = await new PaymentInbox(manager).record({
        provider: this.gateway.provider,
        eventId: payment.eventId,
        orderId: payment.orderId,
        status: payment.providerStatus,
        amountUah: payment.amountUah,
        payload: payment.payload,
      });

      if (!fresh) {
        return;
      }

      if (!payment.paid) {
        this.logger.warn(
          `liqpay reported ${payment.providerStatus} for ${props.orderNumber}; the order stays pending`,
        );

        return;
      }

      if (payment.currency !== 'UAH' || payment.amountUah !== props.totalUah) {
        throw new PaymentMismatchError(
          props.orderNumber,
          props.totalUah,
          payment.amountUah,
          payment.currency,
        );
      }

      try {
        order.pay(payment.reference, this.gateway.provider);
      } catch (error) {
        if (error instanceof InvalidTransitionError) {
          this.logger.error(
            `a payment arrived for ${props.orderNumber}, which is ${props.status}; an operator has to resolve it`,
          );
        }

        throw error;
      }

      await new InventoryPublicApi(manager).commit(order.id);
      await repository.save(order);
      await new OutboxService(manager).add(order.pullEvents());
    });
  }
}
```

A refusal rolls the inbox row back with everything else. That is deliberate: an underpayment or a payment on a cancelled order has not been dealt with, and swallowing the retry would hide it.

- [ ] **Step 6: Write the controller**

`apps/api/src/contexts/orders/api/liqpay-webhook.controller.ts`:

```ts
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ConfirmPaymentHandler } from '../application/commands/confirm-payment.handler';

@Controller('webhooks')
export class LiqPayWebhookController {
  constructor(private readonly confirm: ConfirmPaymentHandler) {}

  @Post('liqpay')
  @HttpCode(200)
  async receive(
    @Body() body: { data?: unknown; signature?: unknown },
  ): Promise<{ received: true }> {
    await this.confirm.execute(body);

    return { received: true };
  }
}
```

- [ ] **Step 7: Wire the module**

In `apps/api/src/contexts/orders/orders.module.ts`, add the imports and register the gateway, the handler and the controller:

```ts
import { LiqPayWebhookController } from './api/liqpay-webhook.controller';
import { ConfirmPaymentHandler } from './application/commands/confirm-payment.handler';
import { PAYMENT_GATEWAY } from './domain/ports/payment-gateway.port';
import { LiqPayGateway } from './infrastructure/adapters/liqpay/liqpay.gateway';
```

```ts
  controllers: [OrdersController, LiqPayWebhookController],
  providers: [
    PlaceOrderHandler,
    ConfirmPaymentHandler,
    GetOrderByTokenQuery,
    ReleaseExpiredReservationsJob,
    OrdersPublicApi,
    { provide: ORDER_REPOSITORIES, useClass: TypeOrmOrderRepositoryFactory },
    { provide: PAYMENT_GATEWAY, useClass: LiqPayGateway },
  ],
```

- [ ] **Step 8: Run the test to verify it passes**

Run: `pnpm --filter @art-mento/api test:e2e -- liqpay-webhook`
Expected: PASS, 7 tests

- [ ] **Step 9: Type check and run the whole api suite**

Run: `pnpm --filter @art-mento/api exec tsc --noEmit`
Expected: no output

Run: `pnpm --filter @art-mento/api test:e2e`
Expected: PASS, every suite

- [ ] **Step 10: Commit**

```bash
git add apps/api/src/contexts/orders apps/api/test/liqpay-webhook.e2e-spec.ts
git commit -m "feat: pay an order from a verified liqpay webhook"
```

---

## Task 8: A hand-off minted on every read

**Files:**
- Create: `apps/api/src/contexts/orders/application/queries/payment-offer.ts`
- Modify: `apps/api/src/contexts/orders/application/queries/get-order-by-token.query.ts`
- Modify: `apps/api/src/contexts/orders/api/orders.controller.ts`, `apps/api/src/contexts/orders/public-api.ts`, `apps/api/src/contexts/orders/orders.module.ts`
- Modify: `apps/web/src/shared/api/orders.ts`, `apps/web/src/app/[locale]/(checkout)/order/[token]/page.tsx`, `apps/web/src/app/api/orders/route.spec.ts`
- Test: `apps/api/test/orders-api.e2e-spec.ts`

**Interfaces:**
- Consumes: `PaymentGateway`, `PAYMENT_GATEWAY` (Task 5); `PlacedOrder`, `OrderByToken`, `PaymentHandoff` (Task 1)
- Produces:

```ts
interface OrderReadModel {
  id: string;
  confirmationToken: string;
  reservedUntil: Date;
  view: OrderView;
}

class PaymentOffer {
  for(read: OrderReadModel, now?: Date): PaymentHandoff | null;
}
```

`GetOrderByTokenQuery.execute(token)` now returns `OrderReadModel | null`, not `OrderView | null`.

- [ ] **Step 1: Write the failing test**

Append inside `describe('orders HTTP surface', ...)` in `apps/api/test/orders-api.e2e-spec.ts`:

```ts
  it('answers a placed order with a hand-off for the total it charges', async () => {
    const id = await withCart(1);
    const response = await http()
      .post('/api/orders')
      .set('x-cart-session', id)
      .send(body())
      .expect(201);

    const placed = response.body as PlacedOrder;
    const payload = JSON.parse(
      Buffer.from(placed.payment?.data ?? '', 'base64').toString('utf8'),
    ) as Record<string, string>;

    expect(placed.payment?.provider).toBe('liqpay');
    expect(placed.payment?.url).toBe('https://www.liqpay.ua/api/3/checkout');
    expect(payload.amount).toBe(
      `${Math.trunc(placed.order.totalUah / 100)}.${String(placed.order.totalUah % 100).padStart(2, '0')}`,
    );
    expect(payload.currency).toBe('UAH');
  });

  it('mints the hand-off again when the confirmation page is read', async () => {
    const id = await withCart(1);
    const placed = (
      await http().post('/api/orders').set('x-cart-session', id).send(body()).expect(201)
    ).body as PlacedOrder;

    const read = (
      await http()
        .get(`/api/orders/by-token/${placed.confirmationToken}`)
        .expect(200)
    ).body as OrderByToken;

    expect(read.order.orderNumber).toBe(placed.order.orderNumber);
    expect(read.payment?.data).toBe(placed.payment?.data);
  });

  it('offers no hand-off once the order is cancelled', async () => {
    const id = await withCart(1);
    const placed = (
      await http().post('/api/orders').set('x-cart-session', id).send(body()).expect(201)
    ).body as PlacedOrder;

    await appDataSource.query(
      `UPDATE orders."order" SET status = 'cancelled' WHERE confirmation_token = $1`,
      [placed.confirmationToken],
    );

    const read = (
      await http().get(`/api/orders/by-token/${placed.confirmationToken}`).expect(200)
    ).body as OrderByToken;

    expect(read.order.status).toBe('cancelled');
    expect(read.payment).toBeNull();
  });

  it('offers no hand-off once the hold has run out', async () => {
    const id = await withCart(1);
    const placed = (
      await http().post('/api/orders').set('x-cart-session', id).send(body()).expect(201)
    ).body as PlacedOrder;

    await appDataSource.query(
      `UPDATE orders."order" SET reserved_until = now() - interval '1 minute' WHERE confirmation_token = $1`,
      [placed.confirmationToken],
    );

    const read = (
      await http().get(`/api/orders/by-token/${placed.confirmationToken}`).expect(200)
    ).body as OrderByToken;

    expect(read.payment).toBeNull();
  });
```

Add `OrderByToken` to the type import at the top of the file:

```ts
import type { OrderByToken, OrderView, PlacedOrder } from '@art-mento/shared-types';
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @art-mento/api test:e2e -- orders-api`
Expected: FAIL, `placed.payment` is undefined and the read answers a bare view

- [ ] **Step 3: Turn the query into a read model**

In `apps/api/src/contexts/orders/application/queries/get-order-by-token.query.ts`, add `id` and `reserved_until` to the interface and the `SELECT`, and return the read model:

```ts
interface OrderRow {
  id: string;
  reserved_until: Date;
  order_number: string;
```

```ts
      `SELECT o.id, o.reserved_until, o.order_number, o.status, o.subtotal_uah, o.shipping_uah, o.total_uah,
```

```ts
export interface OrderReadModel {
  id: string;
  confirmationToken: string;
  reservedUntil: Date;
  view: OrderView;
}
```

```ts
  async execute(token: string): Promise<OrderReadModel | null> {
```

and replace the returned object with:

```ts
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
        delivery: { method: row.delivery_method, address: row.delivery_address },
        customer: {
          name: row.customer_name,
          phone: row.customer_phone,
          email: row.customer_email,
        },
        placedAt: row.placed_at.toISOString(),
      },
    };
```

- [ ] **Step 4: Write the offer**

`apps/api/src/contexts/orders/application/queries/payment-offer.ts`:

```ts
import { Inject, Injectable } from '@nestjs/common';
import type { PaymentHandoff } from '@art-mento/shared-types';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../../domain/ports/payment-gateway.port';
import type { OrderReadModel } from './get-order-by-token.query';

@Injectable()
export class PaymentOffer {
  constructor(@Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway) {}

  for(read: OrderReadModel, now: Date = new Date()): PaymentHandoff | null {
    if (read.view.status !== 'pending' || read.reservedUntil.getTime() <= now.getTime()) {
      return null;
    }

    return this.gateway.checkout({
      orderId: read.id,
      orderNumber: read.view.orderNumber,
      totalUah: read.view.totalUah,
      confirmationToken: read.confirmationToken,
    });
  }
}
```

- [ ] **Step 5: Carry it through the public api and the controller**

In `apps/api/src/contexts/orders/public-api.ts`, inject the offer and return it:

```ts
import { PaymentOffer } from './application/queries/payment-offer';
```

```ts
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly byToken: GetOrderByTokenQuery,
    private readonly offer: PaymentOffer,
  ) {}

  async findPlaced(id: string): Promise<PlacedOrder | null> {
    const rows = await this.dataSource.query<{ confirmation_token: string }[]>(
      'SELECT confirmation_token FROM orders."order" WHERE id = $1',
      [id],
    );

    if (rows.length === 0) {
      return null;
    }

    const read = await this.byToken.execute(rows[0].confirmation_token);

    return read
      ? {
          order: read.view,
          confirmationToken: rows[0].confirmation_token,
          payment: this.offer.for(read),
        }
      : null;
  }
```

In `apps/api/src/contexts/orders/api/orders.controller.ts`, swap the type import to `OrderByToken`, inject `PaymentOffer`, and replace `readByToken`:

```ts
  @Get('by-token/:token')
  async readByToken(@Param('token') token: string): Promise<OrderByToken> {
    const read = await this.byToken.execute(token);

    if (!read) {
      throw new OrderNotFoundError(token);
    }

    return { order: read.view, payment: this.offer.for(read) };
  }
```

In `apps/api/src/contexts/orders/orders.module.ts`, add `PaymentOffer` to `providers`.

- [ ] **Step 6: Run the test to verify it passes**

Run: `pnpm --filter @art-mento/api test:e2e -- orders-api`
Expected: PASS, the four new cases included

- [ ] **Step 7: Follow the shape into the web app**

In `apps/web/src/shared/api/orders.ts`:

```ts
import type { OrderByToken, PlaceOrderInput, PlacedOrder } from '@art-mento/shared-types';
```

```ts
export const readOrder = (token: string): Promise<OrderByToken> =>
  call<OrderByToken>(`/orders/by-token/${encodeURIComponent(token)}`, { method: 'GET' });
```

In `apps/web/src/app/[locale]/(checkout)/order/[token]/page.tsx`, the fetched value is now the wrapper:

```ts
  const read = await readOrder(token).catch(() => null);

  if (!read) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-[720px] px-6 py-10">
      <OrderConfirmation order={read.order} locale={locale} />
    </main>
  );
```

In `apps/web/src/app/api/orders/route.spec.ts`, add `payment: null` to the `placed` fixture so it matches the contract.

- [ ] **Step 8: Type check both apps and run the web suite**

Run: `pnpm --filter @art-mento/api exec tsc --noEmit`
Expected: no output

Run: `pnpm --filter @art-mento/web type-check`
Expected: no output

Run: `pnpm --filter @art-mento/web test`
Expected: PASS, every file

- [ ] **Step 9: Commit**

```bash
git add apps/api/src/contexts/orders apps/api/test/orders-api.e2e-spec.ts apps/web/src
git commit -m "feat: mint a payment hand-off on every read"
```

---

## Task 9: Paying, and watching the order settle

**Files:**
- Create: `apps/web/src/features/checkout/ui/liqpay-handoff.tsx`
- Create: `apps/web/src/features/checkout/ui/order-confirmation.spec.tsx`
- Modify: `apps/web/src/features/checkout/ui/order-confirmation.tsx`, `checkout-form.tsx`
- Modify: `apps/web/src/app/[locale]/(checkout)/order/[token]/page.tsx`
- Modify: `apps/web/messages/uk.json`, `apps/web/messages/en.json`

**Interfaces:**
- Consumes: `OrderByToken`, `PaymentHandoff` (Task 1); `GET /api/orders/[token]` answering `OrderByToken` (Task 8)
- Produces: `LiqPayHandoff({ payment, autoSubmit })`, `OrderConfirmation({ initial, token, locale, autoPay })`

The confirmation page is entered two ways. Straight after placement the checkout form pushes `?pay=1` and the hand-off submits itself. Coming back from LiqPay the url carries `?from=liqpay`, nothing submits itself, and the page polls until the webhook lands.

- [ ] **Step 1: Write the failing test**

`apps/web/src/features/checkout/ui/order-confirmation.spec.tsx`:

```tsx
import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrderByToken } from '@art-mento/shared-types';
import messages from '../../../../messages/en.json';
import { OrderConfirmation } from './order-confirmation';

const TOKEN = '05378215-3258-408c-872d-8e5333570324';

const payment = {
  provider: 'liqpay' as const,
  url: 'https://www.liqpay.ua/api/3/checkout',
  data: 'eyJ2ZXJzaW9uIjozfQ==',
  signature: '5ChGmZ0Lly6BiSauG0Lzn/R7Ew0=',
};

const read = (over: Partial<OrderByToken> = {}): OrderByToken => ({
  order: {
    orderNumber: 'AM-2026-0007',
    status: 'pending',
    lines: [],
    subtotalUah: 1055000,
    shippingUah: 8000,
    totalUah: 1063000,
    currency: 'UAH',
    delivery: { method: 'nova-poshta-branch', address: 'Київ, відділення 123' },
    customer: { name: 'Оксана', phone: '+380671234567' },
    placedAt: '2026-08-28T10:00:00.000Z',
  },
  payment,
  ...over,
});

const renderPage = (initial: OrderByToken, autoPay = false) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <OrderConfirmation initial={initial} token={TOKEN} locale="en" autoPay={autoPay} />
    </NextIntlClientProvider>,
  );

describe('OrderConfirmation', () => {
  beforeEach(() => {
    global.fetch = (() =>
      Promise.resolve(new Response(JSON.stringify(read()), { status: 200 }))) as never;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('offers a form that posts the hand-off to LiqPay', () => {
    renderPage(read());

    const button = screen.getByRole('button', { name: messages.checkout.pay });
    const form = button.closest('form') as HTMLFormElement;

    expect(form.getAttribute('action')).toBe('https://www.liqpay.ua/api/3/checkout');
    expect(form.getAttribute('method')).toBe('post');
    expect((form.elements.namedItem('data') as HTMLInputElement).value).toBe(payment.data);
    expect((form.elements.namedItem('signature') as HTMLInputElement).value).toBe(
      payment.signature,
    );
  });

  it('submits itself when the buyer has just placed the order', () => {
    const submit = vi
      .spyOn(HTMLFormElement.prototype, 'submit')
      .mockImplementation(() => undefined);

    renderPage(read(), true);

    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('waits for the buyer to click when they came back from LiqPay', () => {
    const submit = vi
      .spyOn(HTMLFormElement.prototype, 'submit')
      .mockImplementation(() => undefined);

    renderPage(read(), false);

    expect(submit).not.toHaveBeenCalled();
  });

  it('polls while the order is pending and shows it paid once the webhook lands', async () => {
    vi.useFakeTimers();
    const paid = read({ order: { ...read().order, status: 'paid' }, payment: null });
    const calls: string[] = [];

    global.fetch = ((url: string) => {
      calls.push(url);

      return Promise.resolve(new Response(JSON.stringify(paid), { status: 200 }));
    }) as never;

    renderPage(read());

    expect(screen.getByText(messages.checkout.awaitingPayment)).toBeDefined();

    await vi.advanceTimersByTimeAsync(3000);
    await waitFor(() => expect(screen.getByText(messages.checkout.paid)).toBeDefined());

    expect(calls[0]).toBe(`/api/orders/${TOKEN}`);

    await vi.advanceTimersByTimeAsync(9000);
    expect(calls).toHaveLength(1);
  });

  it('shows a cancelled order with nothing left to pay', () => {
    renderPage(read({ order: { ...read().order, status: 'cancelled' }, payment: null }));

    expect(screen.getByText(messages.checkout.cancelled)).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.checkout.pay })).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @art-mento/web test -- order-confirmation`
Expected: FAIL, `OrderConfirmation` does not take `initial`, and `checkout.pay` is not a message

- [ ] **Step 3: Add the messages**

In `apps/web/messages/uk.json`, inside `checkout`:

```json
    "pay": "Оплатити",
    "payAgain": "Оплатити ще раз",
    "paid": "Оплачено. Дякуємо!",
    "checking": "Перевіряємо оплату…",
```

In `apps/web/messages/en.json`, inside `checkout`:

```json
    "pay": "Pay",
    "payAgain": "Pay again",
    "paid": "Paid. Thank you!",
    "checking": "Checking the payment…",
```

- [ ] **Step 4: Write the hand-off**

`apps/web/src/features/checkout/ui/liqpay-handoff.tsx`:

```tsx
'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import type { PaymentHandoff } from '@art-mento/shared-types';

interface Props {
  payment: PaymentHandoff;
  autoSubmit: boolean;
  label: string;
}

export function LiqPayHandoff({ payment, autoSubmit, label }: Props) {
  const t = useTranslations();
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (autoSubmit) {
      form.current?.submit();
    }
  }, [autoSubmit]);

  return (
    <form ref={form} method="post" action={payment.url} className="mt-6">
      <input type="hidden" name="data" value={payment.data} readOnly />
      <input type="hidden" name="signature" value={payment.signature} readOnly />
      <button
        type="submit"
        className="w-full rounded-sm bg-ink-900 px-6 py-4 text-sm text-paper transition-colors hover:bg-gold-500"
      >
        {t(label)}
      </button>
    </form>
  );
}
```

- [ ] **Step 5: Rewrite the confirmation panel**

`apps/web/src/features/checkout/ui/order-confirmation.tsx`:

```tsx
'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Locale, OrderByToken } from '@art-mento/shared-types';
import { LiqPayHandoff } from './liqpay-handoff';
import { OrderSummary } from './order-summary';

interface Props {
  initial: OrderByToken;
  token: string;
  locale: Locale;
  autoPay: boolean;
}

const STATUS_KEY: Record<string, string> = {
  pending: 'checkout.awaitingPayment',
  paid: 'checkout.paid',
  cancelled: 'checkout.cancelled',
};

const POLL_INTERVAL_MS = 3000;
const POLL_LIMIT_MS = 120_000;

export function OrderConfirmation({ initial, token, locale, autoPay }: Props) {
  const t = useTranslations();
  const [read, setRead] = useState(initial);
  const status = read.order.status;
  const payable = read.payment !== null;

  useEffect(() => {
    if (status !== 'pending' || !payable) {
      return;
    }

    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started > POLL_LIMIT_MS) {
        clearInterval(timer);

        return;
      }

      void fetch(`/api/orders/${token}`, { cache: 'no-store' })
        .then((response) => (response.ok ? (response.json() as Promise<OrderByToken>) : null))
        .then((next) => {
          if (next) {
            setRead(next);
          }
        })
        .catch(() => undefined);
    }, POLL_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [status, payable, token]);

  return (
    <section>
      <h1 className="font-display text-3xl leading-tight">
        {t('checkout.orderNumber')} {read.order.orderNumber}
      </h1>

      <p className="mt-3 text-sm text-ink-600">{t(STATUS_KEY[status] ?? 'checkout.thanks')}</p>

      {read.payment ? (
        <LiqPayHandoff
          payment={read.payment}
          autoSubmit={autoPay}
          label={autoPay ? 'checkout.pay' : 'checkout.payAgain'}
        />
      ) : null}

      <div className="mt-8">
        <OrderSummary
          lines={read.order.lines}
          subtotalUah={read.order.subtotalUah}
          shippingUah={read.order.shippingUah}
          totalUah={read.order.totalUah}
          locale={locale}
        />
      </div>
    </section>
  );
}
```

The test asks for the button by `checkout.pay`, so keep that label on the freshly-placed path and `checkout.payAgain` on the return path.

- [ ] **Step 6: Pass the query string down the page**

`apps/web/src/app/[locale]/(checkout)/order/[token]/page.tsx`:

```tsx
export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; token: string }>;
  searchParams: Promise<{ pay?: string }>;
}) {
  const { locale: rawLocale, token } = await params;
  const locale = asLocale(rawLocale);
  const read = await readOrder(token).catch(() => null);

  if (!read) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-[720px] px-6 py-10">
      <OrderConfirmation
        initial={read}
        token={token}
        locale={locale}
        autoPay={(await searchParams).pay === '1'}
      />
    </main>
  );
}
```

- [ ] **Step 7: Send the buyer there with the flag**

In `apps/web/src/features/checkout/ui/checkout-form.tsx`, change the push:

```ts
      router.push(`/${locale}/order/${placed.confirmationToken}?pay=1`);
```

- [ ] **Step 8: Run the web tests to verify they pass**

Run: `pnpm --filter @art-mento/web test`
Expected: PASS, `order-confirmation.spec.tsx` included and `messages.spec.ts` still green

- [ ] **Step 9: Type check and lint**

Run: `pnpm --filter @art-mento/web type-check`
Expected: no output

Run: `pnpm lint`
Expected: no errors

- [ ] **Step 10: Commit**

```bash
git add apps/web/src apps/web/messages
git commit -m "feat: pay from the confirmation page and watch it settle"
```

---

## Task 10: Verify by hand, then document

**Files:**
- Modify: `docs/backend-architecture.md`, `docs/system-design.md`, `docs/superpowers/specs/2026-08-23-order-placement-design.md`

- [ ] **Step 1: Run everything**

```bash
pnpm test
pnpm --filter @art-mento/api test:e2e
pnpm --filter @art-mento/api exec tsc --noEmit
pnpm --filter @art-mento/web type-check
pnpm lint
```

Expected: green, all of it. Paste the counts into Step 4.

- [ ] **Step 2: Put the API behind a public address**

```bash
docker compose up -d
pnpm --filter @art-mento/api migration:run
pnpm --filter @art-mento/api seed:content
pnpm --filter @art-mento/api build
```

Start a tunnel to the API port and note the address it gives you:

```bash
cloudflared tunnel --url http://localhost:4200
```

Set `API_PUBLIC_URL` in `.env` to that address, keep `LIQPAY_SANDBOX=true`, then start both apps with their ports passed explicitly: the API on 4200 (`PORT=4200 node dist/main` from `apps/api`) and the web app on 3200 (`PORT=3200 API_URL=http://localhost:4200/api pnpm --filter @art-mento/web dev`). The gateway reads `API_PUBLIC_URL` when it mints `server_url`, so a stale value means LiqPay posts into the void.

- [ ] **Step 3: Walk it through**

1. Add a ring, open `/uk/checkout`, place the order. The confirmation page opens and posts you to LiqPay on its own.
2. Pay with a sandbox card. You land back on `/uk/order/<token>?from=liqpay`.
3. Without reloading, the status turns from `Очікує оплати.` to `Оплачено. Дякуємо!` within a few seconds.
4. `SELECT status, payment_provider, payment_reference FROM orders."order" WHERE …` — `paid`, `liqpay`, and the payment id.
5. `SELECT stock_count, reserved_count FROM inventory.stock_item WHERE sku = …` — both fell by the quantity ordered, and `inventory.reservation` has no row for that order.
6. `SELECT provider, event_id, status FROM orders.processed_event` — one row, its `event_id` ending `:success`.
7. Replay the callback by hand: take the row's payload, sign it with your private key, and `curl -X POST --data-urlencode data=… --data-urlencode signature=… <tunnel>/api/webhooks/liqpay`. It answers `200`, and nothing in the two tables above moves.
8. Place a second order, do not pay it, and `UPDATE orders."order" SET reserved_until = now() - interval '1 minute'`. Within a minute the sweep cancels it, `reserved_count` falls back, and reloading the confirmation page shows the cancellation with no pay button.

- [ ] **Step 4: Paste the evidence into the plan**

A green run, not an assumption. Under a `## Verification` heading at the end of this file, paste the test counts, the order number, the two stock readings before and after, the inbox row, the replayed callback's `200`, and the sweep's log line.

- [ ] **Step 5: Update the docs**

`docs/backend-architecture.md`: in the API surface table, `POST /webhooks/{stripe,liqpay,crypto}` becomes `POST /webhooks/liqpay` marked built, with Stripe and NOWPayments named as planned. In the context map, `orders` now owns payment confirmation as well as placement, and the `payments` row keeps only the providers that are still unbuilt. The "Webhooks: inbox first" section already describes this flow; correct step 2 to name `orders.processed_event` and its `payment_id:status` key.

`docs/system-design.md`: the checkout flow no longer stops at `pending`. Say that LiqPay is built, that the webhook is what pays an order, that the confirmation page polls rather than trusting the redirect, and that stock is decremented on payment rather than at placement.

`docs/superpowers/specs/2026-08-23-order-placement-design.md`: `PlacedOrder.payment` is `PaymentHandoff | null`, because a replayed idempotency key can name an order whose hold has already expired.

- [ ] **Step 6: Commit**

```bash
git add docs
git commit -m "docs: record the payment rail"
```

---

## Self-Review

**Spec coverage:** §1 payment truth by webhook → Tasks 5, 7 · §2 `processed_event` → Task 2 · §2 composite event id → Tasks 5, 7 · §3 `PaymentHandoff`, `PlacedOrder`, `OrderByToken` → Task 1 · §3 hand-off re-minted on read → Task 8 · §4 signature checked before parsing → Task 5 · §4 amount and currency checked against the order → Task 7 · §4 a repeat does nothing → Tasks 2, 7 · §4 money crosses one boundary → Task 3 · §4 uuid rather than order number → Task 5 · §4 the page polls and infers nothing → Task 9 · §5 files → Tasks 1–9 · §6 errors → Tasks 5, 7 · §7 pure tests → Tasks 3, 4, 5, 6 · §7 e2e → Tasks 7, 8 · §7 web → Task 9 · §7 by hand → Task 10 · §8 out of scope → untouched.

**Deliberate departures, flagged rather than hidden:**

- `PlacedOrder.payment` is nullable where the spec wrote it non-null. A replayed idempotency key can answer an order the sweep has already cancelled. Task 10 corrects the spec.
- `result_url` hard-codes the `uk` locale. Placement carries no locale today, and threading one through the order aggregate to build a redirect would be a wider change than this slice earns. An English buyer returns to the Ukrainian confirmation page; the status text is the same status either way.
- `wait_accept` does not count as paid, only `success` and `sandbox` do. LiqPay holds the money for an unverified shop in that state; recorded but unpaid is the honest reading of a settlement that has not happened yet, and it stops LiqPay's two-stage notification from reaching `order.pay` twice.
- `API_PUBLIC_URL` is new and not in the spec's env list. The webhook has to name an address LiqPay can reach, and `WEB_URL` is the wrong host.
- The `order.paid` outbox row has no consumer. `OutboxPublisher.drain` filters on `content.published`, and confirmation emails are out of scope. The row is written so the consumer that arrives later has a history to read.
- A mismatch or a refused transition rolls back the inbox row along with everything else, so the provider's retry is refused again rather than silently swallowed.

**Type consistency:** `PaymentHandoff` is defined in Task 1 and returned unchanged by Tasks 5, 8 and 9. `PaymentCheckout` and `VerifiedPayment` are defined in Task 5 and consumed in Tasks 7 and 8. `OrderReadModel` is defined in Task 8 and consumed by `PaymentOffer` in the same task. `PaymentInbox.record` returns `boolean` in Task 7 and is called nowhere else. `Order.pay(reference, provider)` keeps the signature the first plan gave it; Task 6 only adds the event it raises.

**Known traps:**

- `apps/api/test/config.e2e-spec.ts` parses the real `.env`. The API will not start, and that suite will not pass, until `LIQPAY_PUBLIC_KEY` and `LIQPAY_PRIVATE_KEY` are set locally. Task 5 Step 9 is not optional.
- The e2e suites truncate `orders."order" CASCADE`, which reaches `processed_event` through its foreign key. Nothing extra to clean up.
- Nest parses `application/x-www-form-urlencoded` by default, which is what LiqPay posts and what supertest's `.type('form')` sends. Do not add a JSON-only pipe to the webhook route.
- `order-confirmation.tsx` becomes a client component. The page stays a server component and passes the first read down as a prop, so the page still renders correctly with JavaScript disabled — minus the poll.

## Verification

Run on 2026-09-01, branch `feat/orders`, against the Compose Postgres, Redis and MinIO. Step 1 of Task 10 is the automated sweep below; Steps 2 through 4, the by-hand sandbox payment through LiqPay's real servers, could not run here — the repo's `.env` carries only placeholder LiqPay keys and no public tunnel was started, per this session's scope ruling. That walkthrough is outstanding and handed back to the repo owner; what it needs is listed at the end of this section.

The counts below are the final ones, re-run after the whole-branch review's fix wave. That wave stopped `wait_accept` from paying an order, whitelisted the fields kept from a LiqPay callback, corrected a misleading refusal log, gave the confirmation poll visible state, and closed four test gaps — so it moved every count upward from the sweep first recorded here.

**`pnpm test`** — 4/4 package tasks green.
- `@art-mento/api`: 101 tests passed.
- `@art-mento/web`: 33 files, 231 tests passed.
- `@art-mento/shared-types`: 68 tests passed.

**`pnpm --filter @art-mento/api test:e2e`** — 20 suites, 207 tests passed. The run logs `Redis is unreachable` and `revalidation answered 500` lines from tests that deliberately exercise those failure paths, and jest warns that it did not exit within a second of finishing; no test failed.

**`pnpm --filter @art-mento/api exec tsc --noEmit`** — clean, no output.

**`pnpm --filter @art-mento/web type-check`** — clean: route types generated, `tsc --noEmit` reported nothing.

**`pnpm lint`** — both `@art-mento/api` and `@art-mento/web` clean, run with `turbo run lint --force` to bypass the task cache and get a fresh result rather than a replayed one.

**Outstanding: the by-hand sandbox payment (brief Steps 2 to 4).** Not run. To run it, the repo owner needs:
- A real LiqPay merchant console account with sandbox mode on, and its sandbox `LIQPAY_PUBLIC_KEY` and `LIQPAY_PRIVATE_KEY` set in `.env`, replacing the placeholders this session found there.
- `docker compose up -d`, `pnpm --filter @art-mento/api migration:run`, `pnpm --filter @art-mento/api seed:content`, `pnpm --filter @art-mento/api build`.
- A tunnel to the API port, e.g. `cloudflared tunnel --url http://localhost:4200`, and `API_PUBLIC_URL` in `.env` set to the address it prints — the gateway reads that variable when it mints `server_url`, so a stale value means LiqPay posts into the void.
- Both apps started with their ports passed explicitly: the API on 4200 (`PORT=4200 node dist/main` from `apps/api`), the web app on 3200 (`PORT=3200 API_URL=http://localhost:4200/api pnpm --filter @art-mento/web dev`).
- Then the walkthrough in brief Step 3: place an order at `/uk/checkout`, pay with a sandbox card, watch the confirmation page turn to `Оплачено. Дякуємо!` without a reload, check `orders."order"` and `inventory.stock_item` before and after, check `orders.processed_event` for the one row ending `:success`, replay the callback by hand with a freshly signed payload and confirm it answers `200` and moves nothing, then place a second order, force its `reserved_until` into the past, and watch the sweep cancel it within a minute.
