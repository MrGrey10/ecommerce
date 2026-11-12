# Payment Rails and Stripe Implementation Plan (1 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A buyer on the confirmation page of a pending order chooses LiqPay or Stripe (test mode); a signature-verified webhook from either pays the order; a payment that cannot pay its order is recorded and shown in `/admin/payments` instead of being rolled back.

**Architecture:** The single `PAYMENT_GATEWAY` becomes a list of `PaymentRail`s keyed by method. `StartPaymentHandler` extends the order's hold (capped at placement + 60 minutes) and asks the chosen rail for what the browser needs. Each webhook controller verifies with its own rail and hands a `VerifiedPayment` to one shared `SettlePaymentHandler`, which pays the order or records a payment exception, in one transaction, and never answers non-2xx for a verified payment it cannot use.

**Tech Stack:** NestJS 11 (raw body enabled), TypeORM 0.3 migrations, PostgreSQL 16, `stripe` (official Node SDK, latest at install time, pinned exact), Zod 4 contracts in `@art-mento/shared-types`, Next.js 16 App Router, jest + supertest (api), vitest (web).

**Spec:** `docs/superpowers/specs/2026-11-12-stripe-and-crypto-payments-design.md` — this plan covers §7, §7.1, §7.2, §8, and the payment-exception half of §9.7. Plans 2 (crypto on Base) and 3 (crypto on Sui) follow and are written after this one lands, against the interfaces it produces.

**Predecessor:** `docs/superpowers/plans/2026-08-28-01-payment-rail.md`, complete. LiqPay pays orders through `ConfirmPaymentHandler`; the reservation sweep cancels pending orders past `reservedUntil`.

## Global Constraints

- No comments in code, in any language or config file. Exceptions: `#` section headers in `.env.example`, and tool pragmas such as `eslint-disable` that carry no prose.
- No AI attribution in commits or PR bodies: no `Co-Authored-By`, no "generated with" footer.
- Test first: write the failing test, run it, watch it fail, then implement.
- Run `pnpm --filter @art-mento/api exec tsc --noEmit` and `pnpm --filter @art-mento/web type-check` after every edit batch.
- Migrations only; `synchronize` stays off.
- Money is integer kopiyky. Stripe's smallest unit for UAH is the kopiyka, so `totalUah` passes to Stripe unchanged, as `unit_amount`, with currency `uah`.
- A context is entered only through its `public-api.ts`; `apps/web` features never import another feature.
- Every user-facing storefront string has a key in both `messages/uk.json` and `messages/en.json`. Admin copy is English, inline, like the rest of `/admin`.
- Web tests: `.spec.ts` under node, `.spec.tsx` under jsdom, vitest only; no `@testing-library/jest-dom`.
- An order becomes `paid` only from a signature-verified webhook. A redirect back from Stripe or LiqPay proves nothing.
- The hold only ever extends, never shortens, and never past `placedAt + ORDER_HOLD_CAP_MINUTES` (60).
- A verified payment that cannot pay its order (order not `pending`, or amount/currency mismatch) is recorded in `orders.payment_exception`, the order and stock stay untouched, and the webhook answers `200`.
- Test-mode Stripe keys only (`sk_test_…`). The API refuses to boot with a `sk_live_` key.

## Review Focus

1. A Stripe webhook body parsed as JSON before verification. Signature checks must run on the raw bytes; a re-serialised body fails every real event. Owned by Task 5 (e2e signs a raw string and posts it verbatim).
2. A buyer who returns from Stripe before the webhook lands sees "awaiting payment" and the page must keep polling even when no method is still offered. Owned by Task 4.
3. Two quick clicks on "Pay by card" create two Stripe sessions; the earlier one must be expired, and if both are paid the second payment becomes an exception, not a second `paid`. Owned by Tasks 3 and 5.
4. `stripe trigger checkout.session.completed` from the CLI sends an event with no `orderId` metadata; it must answer `200` and change nothing. Owned by Task 5.
5. A hold that is already close to the cap: Stripe needs 30 minutes, so it must not be offered when fewer than 30 minutes of cap remain, and starting it anyway must be refused. Owned by Tasks 1 and 3.

---

## File Structure

**Create — `packages/shared-types/src/orders/`**
- `payment-methods.ts` and `payment-methods.spec.ts` — `ORDER_HOLD_CAP_MINUTES`, `PAYMENT_METHODS`, `paymentMethodSchema`, `startPaymentInputSchema`, `PaymentStart`, `PaymentExceptionView`

**Create — `apps/api/src/migrations/`**
- `1758000000000-CreatePaymentException.ts` — `orders.payment_exception`
- `1758000000001-CreatePaymentAttempt.ts` — `orders.payment_attempt`

**Create — `apps/api/src/contexts/orders/`**
- `domain/ports/payment-rail.port.ts` — replaces `payment-gateway.port.ts`
- `domain/errors/payment-method-unavailable.error.ts`
- `application/commands/settle-payment.handler.ts` — replaces `confirm-payment.handler.ts`
- `application/commands/start-payment.handler.ts`
- `application/queries/payment-exceptions.query.ts`
- `infrastructure/db/payment-exceptions.ts`
- `infrastructure/db/payment-attempts.ts`
- `infrastructure/adapters/stripe/stripe-client.ts` — `STRIPE_CLIENT` token and factory
- `infrastructure/adapters/stripe/stripe.rail.ts` and `stripe.rail.spec.ts`
- `api/stripe-webhook.controller.ts`
- `api/admin-payments.controller.ts`

**Create — `apps/api/test/`**
- `stripe-webhook.e2e-spec.ts`
- `start-payment.e2e-spec.ts`
- `admin-payments.e2e-spec.ts`

**Create — `apps/web/src/`**
- `app/api/orders/[token]/payment/route.ts` and `route.spec.ts`
- `features/checkout/ui/payment-picker.tsx` and `payment-picker.spec.tsx`
- `app/admin/payments/page.tsx`

**Modify**
- `packages/shared-types/src/orders/orders.ts` and `index` exports — `OrderByToken.methods`, `PlacedOrder` drops `payment`
- `apps/api/src/contexts/orders/domain/entities/order.aggregate.ts` and spec — `extendHold`
- `apps/api/src/contexts/orders/application/queries/payment-offer.ts` — methods instead of one handoff
- `apps/api/src/contexts/orders/infrastructure/adapters/liqpay/liqpay.gateway.ts` → implements `PaymentRail`
- `apps/api/src/contexts/orders/api/liqpay-webhook.controller.ts`, `orders.controller.ts`, `orders.module.ts`, `public-api.ts`
- `apps/api/src/system/config/api-env.schema.ts` and spec — `PAYMENT_METHODS`, `STRIPE_*`
- `apps/api/src/main.ts` — `rawBody: true`
- `apps/api/test/liqpay-webhook.e2e-spec.ts`, `orders-api.e2e-spec.ts`
- `apps/web/src/shared/api/orders.ts`, `shared/admin/client.ts`
- `apps/web/src/features/checkout/ui/order-confirmation.tsx` and spec, `checkout-form.tsx` and spec
- `apps/web/src/app/[locale]/(checkout)/order/[token]/page.tsx`, admin nav in `apps/web/src/app/admin/layout.tsx`
- `apps/web/messages/uk.json`, `en.json`
- `.env.example`, `docs/system-design.md`, `docs/backend-architecture.md`

**Delete**
- `domain/ports/payment-gateway.port.ts`, `application/commands/confirm-payment.handler.ts`, `domain/errors/payment-mismatch.error.ts` (its only caller goes away)

---

### Task 1: Hold cap and `Order.extendHold`

**Files:**
- Create: `packages/shared-types/src/orders/payment-methods.ts`, `payment-methods.spec.ts` (constant only in this task)
- Modify: `apps/api/src/contexts/orders/domain/entities/order.aggregate.ts`, `order.aggregate.spec.ts`
- Test: `apps/api/test/order-repository.e2e-spec.ts`

**Interfaces:**
- Produces: `ORDER_HOLD_CAP_MINUTES = 60` exported from `@art-mento/shared-types`; `Order.extendHold(until: Date): Date` returns the resulting `reservedUntil`; `Order.holdCap(): Date` returns `placedAt + 60 min`.

- [ ] **Step 1: Write the failing domain tests** in `order.aggregate.spec.ts` (placed at `10:00`, hold `10:15`, as the existing `place()` helper does):

```ts
it('extends a pending hold to the time asked for', () => {
  const order = place();
  expect(order.extendHold(new Date('2026-08-23T10:30:00.000Z')).toISOString()).toBe('2026-08-23T10:30:00.000Z');
  expect(order.toProps().reservedUntil.toISOString()).toBe('2026-08-23T10:30:00.000Z');
});

it('never shortens a hold', () => {
  const order = place();
  expect(order.extendHold(new Date('2026-08-23T10:05:00.000Z')).toISOString()).toBe('2026-08-23T10:15:00.000Z');
});

it('caps a hold at an hour after placement', () => {
  const order = place();
  expect(order.extendHold(new Date('2026-08-23T12:00:00.000Z')).toISOString()).toBe('2026-08-23T11:00:00.000Z');
  expect(order.holdCap().toISOString()).toBe('2026-08-23T11:00:00.000Z');
});

it('refuses to extend the hold of an order that is not pending', () => {
  const order = place();
  order.cancel('reservation expired', 'sweep');
  expect(() => order.extendHold(new Date('2026-08-23T10:30:00.000Z'))).toThrow(InvalidTransitionError);
});
```

- [ ] **Step 2: Run** `pnpm --filter @art-mento/api test -- order.aggregate` — Expected: FAIL, `extendHold is not a function`.

- [ ] **Step 3: Implement.** `ORDER_HOLD_CAP_MINUTES = 60` in `payment-methods.ts`, re-exported from the package index. `extendHold` throws `InvalidTransitionError(status, 'pending')` unless pending, then sets `reservedUntil = min(max(current, until), holdCap())`. No transition row; a hold change is not a status change.

- [ ] **Step 4: Add a repository e2e** in `order-repository.e2e-spec.ts`: `it('persists an extended hold')` — save a placed order, load it, `extendHold(+10 min)`, save, load again, expect the new `reservedUntil`.

- [ ] **Step 5: Run** `pnpm --filter @art-mento/api test -- order.aggregate`, `pnpm --filter @art-mento/api test:e2e -- order-repository`, both tsc commands — Expected: PASS, exit 0.

- [ ] **Step 6: Commit** `feat(orders): let a pending order extend its hold`

---

### Task 2: Shared settlement and payment exceptions

**Files:**
- Create: `apps/api/src/migrations/1758000000000-CreatePaymentException.ts`, `infrastructure/db/payment-exceptions.ts`, `application/commands/settle-payment.handler.ts`
- Delete: `application/commands/confirm-payment.handler.ts`, `domain/errors/payment-mismatch.error.ts`
- Modify: `api/liqpay-webhook.controller.ts`, `orders.module.ts`
- Test: `apps/api/test/liqpay-webhook.e2e-spec.ts`

**Interfaces:**
- Consumes: `VerifiedPayment` (unchanged shape, still in the port file until Task 3 moves it).
- Produces:
  - `SettlePaymentHandler.execute(provider: string, payment: VerifiedPayment): Promise<SettleOutcome>` where `type SettleOutcome = 'paid' | 'duplicate' | 'not_paid' | 'exception'`.
  - `PaymentExceptions(manager).record(entry: { provider; eventId; orderId; reference; amountUah; currency; reason: 'order_not_pending' | 'amount_mismatch'; payload }): Promise<void>` and `.list(limit: number): Promise<PaymentExceptionRow[]>`.

Table `orders.payment_exception`: `id uuid pk default gen_random_uuid()`, `provider varchar(16) not null`, `event_id varchar(128) not null`, `order_id uuid null references orders.order on delete set null`, `reference varchar(128) not null`, `amount_uah int not null`, `currency varchar(8) not null`, `reason varchar(32) not null check (reason in ('order_not_pending','amount_mismatch'))`, `payload jsonb not null`, `recorded_at timestamptz not null default now()`; unique `(provider, event_id)`; index on `recorded_at desc`.

- [ ] **Step 1: Rewrite the failing e2e cases** in `liqpay-webhook.e2e-spec.ts`. Replace "refuses a payment for an order the sweep already cancelled" (409, inbox 0) with:

```ts
it('records a payment for a cancelled order as an exception and answers 200', async () => {
  // place, cancel through the sweep as the existing test does, post a signed success
  // expect 200; statusOf(id) === 'cancelled'; inboxCount(id) === 1;
  // exceptionsFor(id) equals [{ provider: 'liqpay', reason: 'order_not_pending', amount_uah: totalUah }];
  // stock() unchanged from before the callback
});

it('records an amount mismatch as an exception and leaves the order pending', async () => {
  // signed success with amount one hryvnia below the total
  // expect 200; statusOf(id) === 'pending'; exceptionsFor(id)[0].reason === 'amount_mismatch'; reserved_count unchanged
});

it('records a second successful payment for a paid order as an exception', async () => {
  // two success callbacks with different payment_id
  // expect both 200; statusOf(id) === 'paid'; exceptionsFor(id) has one row, reason 'order_not_pending'; stock_count decremented once
});

it('records one exception for a retried callback', async () => {
  // the cancelled-order callback posted twice with the same payment_id
  // expect exceptionsFor(id).length === 1
});
```

`exceptionsFor(id)` is a local helper selecting `provider, reason, amount_uah` from `orders.payment_exception` by `order_id`. Every existing passing case in the file stays and keeps passing.

- [ ] **Step 2: Run** `pnpm --filter @art-mento/api test:e2e -- liqpay-webhook` — Expected: FAIL, the new cases get 409 and the table does not exist.

- [ ] **Step 3: Write the migration**, run `pnpm --filter @art-mento/api migration:run`.

- [ ] **Step 4: Implement `SettlePaymentHandler`.** Same transaction and lock as `ConfirmPaymentHandler` today. Order of checks: inbox record (not fresh → `duplicate`); `!payment.paid` → keep today's log lines, `not_paid`; status not `pending` → exception `order_not_pending`, `logger.error`, `exception`; currency not `UAH` or amount ≠ `totalUah` → exception `amount_mismatch`, `exception`; otherwise `order.pay`, inventory commit, save, outbox, `paid`. Nothing throws for a verified payment except `OrderNotFoundError`. The LiqPay controller calls `gateway.verify(body)` then `settle.execute('liqpay', payment)`. Delete `ConfirmPaymentHandler` and `PaymentMismatchError`.

- [ ] **Step 5: Run** the LiqPay e2e, `pnpm --filter @art-mento/api test`, and tsc — Expected: PASS.

- [ ] **Step 6: Commit** `feat(orders): record payments that cannot pay their order`

---

### Task 3: Payment rails and starting a payment (API)

**Files:**
- Create: `domain/ports/payment-rail.port.ts`, `domain/errors/payment-method-unavailable.error.ts`, `application/commands/start-payment.handler.ts`, `apps/api/test/start-payment.e2e-spec.ts`
- Delete: `domain/ports/payment-gateway.port.ts`
- Modify: `packages/shared-types/src/orders/payment-methods.ts` and spec, `orders.ts`; `liqpay.gateway.ts` and spec; `payment-offer.ts`; `orders.controller.ts`; `orders.module.ts`; `api-env.schema.ts` and spec; `apps/api/test/orders-api.e2e-spec.ts`

**Interfaces:**
- Consumes: `Order.extendHold`, `Order.holdCap` (Task 1); `SettlePaymentHandler` (Task 2).
- Produces, in shared-types:
  - `PAYMENT_METHODS = ['liqpay', 'stripe'] as const`, `paymentMethodSchema = z.enum(PAYMENT_METHODS)`, `type PaymentMethod`.
  - `startPaymentInputSchema = z.object({ method: paymentMethodSchema, locale: z.enum(['uk', 'en']) })`, `type StartPaymentInput`.
  - `type PaymentStart = { method: 'liqpay'; handoff: PaymentHandoff } | { method: 'stripe'; url: string }`.
  - `OrderByToken = { order: OrderView; methods: PaymentMethod[] }`; `PlacedOrder` loses `payment`.
- Produces, in the API:
  - `interface PaymentRail { readonly method: PaymentMethod; readonly holdMinutes: number; start(order: PaymentCheckout, holdUntil: Date, locale: 'uk' | 'en'): Promise<PaymentStart>; release(orderId: string): Promise<void> }`, token `PAYMENT_RAILS` (array). `PaymentCheckout` and `VerifiedPayment` move here unchanged.
  - `PaymentOffer.methods(read: OrderReadModel, now?: Date): PaymentMethod[]` — enabled rails, in `PAYMENT_METHODS` order, only while the order is pending and its hold is live, and a rail with `holdMinutes > 0` only if `now + holdMinutes ≤ holdCap`.
  - `StartPaymentHandler.execute(token: string, input: StartPaymentInput, now?: Date): Promise<PaymentStart>`.
  - `POST /orders/by-token/:token/payment` (body `startPaymentInputSchema`) → `200 PaymentStart`; `PaymentMethodUnavailableError` (code `CONFLICT`) when the method is not in `methods()`.
  - Env `PAYMENT_METHODS`: comma list of `PAYMENT_METHODS` values, default `liqpay`.

- [ ] **Step 1: Write the failing tests.**
  - shared-types `payment-methods.spec.ts`: `startPaymentInputSchema` accepts `{ method: 'stripe', locale: 'en' }`, rejects `{ method: 'crypto', locale: 'uk' }` and a missing locale.
  - `api-env.schema.spec.ts`: `PAYMENT_METHODS` defaults to `['liqpay']`; `'liqpay,stripe'` parses to both; `'liqpay,paypal'` fails naming `PAYMENT_METHODS`.
  - `start-payment.e2e-spec.ts` (LiqPay only enabled, as the e2e env is today):

```ts
it('offers liqpay on a fresh pending order', ...)            // GET by-token → methods equal ['liqpay']
it('starts liqpay without moving the hold', ...)              // POST payment {method:'liqpay',locale:'uk'} → 200, body.method 'liqpay', body.handoff.url === LIQPAY_CHECKOUT_URL; reserved_until unchanged
it('refuses a method that is not enabled', ...)               // {method:'stripe'} → 409, error.code 'CONFLICT'
it('offers nothing once the order is cancelled', ...)         // sweep it → methods [] and POST → 409
it('refuses an unknown token', ...)                           // 404
```

  - `orders-api.e2e-spec.ts`: placing an order returns no `payment` field; by-token returns `methods`.

- [ ] **Step 2: Run** the three suites — Expected: FAIL.

- [ ] **Step 3: Implement.** `LiqPayGateway` becomes `LiqPayRail` (file name kept): `method = 'liqpay'`, `holdMinutes = 0`, `start` wraps today's `checkout` as `{ method: 'liqpay', handoff }`, `release` resolves immediately, `verify` stays. `StartPaymentHandler`: read the order by token (`GetOrderByTokenQuery`), check `methods(read, now)` includes the method, then in a transaction `findById` (locks), `extendHold(now + holdMinutes)` when `holdMinutes > 0`, save; after commit call `release(orderId)` on every enabled rail, the chosen one included (so a second Stripe click expires the first session), then `rail.start(checkout, reservedUntil, locale)`. The module provides `PAYMENT_RAILS` from the enabled list in config.

- [ ] **Step 4: Run** all API unit tests, e2e for orders-api, start-payment, liqpay-webhook, and both tsc commands — Expected: PASS.

- [ ] **Step 5: Commit** `feat(orders): choose a payment method on a placed order`

---

### Task 4: Payment picker on the confirmation page

**Files:**
- Create: `apps/web/src/app/api/orders/[token]/payment/route.ts` and `route.spec.ts`, `features/checkout/ui/payment-picker.tsx` and `payment-picker.spec.tsx`
- Modify: `shared/api/orders.ts`, `features/checkout/ui/order-confirmation.tsx` and spec, `checkout-form.tsx` and spec, `app/[locale]/(checkout)/order/[token]/page.tsx`, `messages/uk.json`, `messages/en.json`

**Interfaces:**
- Consumes: `OrderByToken.methods`, `startPaymentInputSchema`, `PaymentStart` (Task 3).
- Produces: `startPayment(token: string, input: StartPaymentInput): Promise<PaymentStart>` in `shared/api/orders.ts`; web route `POST /api/orders/[token]/payment` proxying it through `answerOrder`; `<PaymentPicker token methods locale />`.

Copy (uk / en):
- `checkout.choosePayment`: «Оберіть спосіб оплати» / "Choose how to pay"
- `checkout.method.liqpay`: «Картка (LiqPay)» / "Card (LiqPay)"
- `checkout.method.stripe`: «Картка (Stripe)» / "Card (Stripe)"
- `checkout.paymentUnavailable`: «Цей спосіб оплати зараз недоступний. Оберіть інший.» / "This payment method is not available right now. Choose another."

- [ ] **Step 1: Write the failing tests.**
  - `payment-picker.spec.tsx`: renders one button per method with its label; clicking LiqPay posts `{ method: 'liqpay', locale }` to `/api/orders/<token>/payment` and renders a form whose `action` is the handoff url and submits it; clicking Stripe calls `window.location.assign` with the returned url; a `409` shows `checkout.paymentUnavailable` and re-enables the buttons; buttons are disabled while a request is in flight (a second click sends nothing).
  - `order-confirmation.spec.tsx`: a pending order with `methods: []` keeps polling (Review Focus 2); a paid order renders no picker.
  - `checkout-form.spec.tsx`: after placement the router goes to `/<locale>/order/<token>` with no `?pay=1`.
  - `route.spec.ts`: forwards the body and status, as the sibling routes' specs do.

- [ ] **Step 2: Run** `pnpm --filter @art-mento/web test -- payment-picker order-confirmation checkout-form payment/route` — Expected: FAIL.

- [ ] **Step 3: Implement.** `OrderConfirmation` drops `autoPay`; it renders `<PaymentPicker>` when `methods.length > 0` and polls while `status === 'pending'`. `PaymentPicker` reuses `LiqPayHandoff` with `autoSubmit` for the LiqPay result. The order page stops reading `searchParams.pay`.

- [ ] **Step 4: Run** the web tests, `pnpm --filter @art-mento/web type-check`, `pnpm lint` — Expected: PASS, including `src/i18n/messages.spec.ts`.

- [ ] **Step 5: Commit** `feat(web): pick a payment method on the order page`

---

### Task 5: Stripe rail and webhook

**Files:**
- Create: `apps/api/src/migrations/1758000000001-CreatePaymentAttempt.ts`, `infrastructure/db/payment-attempts.ts`, `infrastructure/adapters/stripe/stripe-client.ts`, `stripe.rail.ts`, `stripe.rail.spec.ts`, `api/stripe-webhook.controller.ts`, `apps/api/test/stripe-webhook.e2e-spec.ts`
- Modify: `apps/api/package.json` (add `stripe`), `api-env.schema.ts` and spec, `apps/api/src/main.ts`, `orders.module.ts`, `apps/api/test/start-payment.e2e-spec.ts`, every e2e spec that creates an app and posts to a webhook (`createNestApplication({ rawBody: true })`), `.env.example`

**Interfaces:**
- Consumes: `PaymentRail`, `PAYMENT_RAILS`, `SettlePaymentHandler`.
- Produces:
  - `STRIPE_CLIENT` token whose value satisfies `Pick<Stripe, 'checkout' | 'webhooks'>`; tests override it with a fake.
  - `StripeRail implements PaymentRail` with `method = 'stripe'`, `holdMinutes = 30`, and `verify(rawBody: Buffer, signature: string): VerifiedPayment | null`.
  - `PaymentAttempts(manager).record({ orderId, provider, reference, expiresAt })` and `.open(orderId, provider): Promise<string[]>` (references not yet released), `.markReleased(reference)`.
  - `POST /webhooks/stripe`.
  - Env: `STRIPE_SECRET_KEY` (must start `sk_test_`), `STRIPE_WEBHOOK_SECRET` (must start `whsec_`), both required when `PAYMENT_METHODS` includes `stripe`.

Table `orders.payment_attempt`: `id uuid pk`, `order_id uuid not null references orders.order on delete cascade`, `provider varchar(16) not null`, `reference varchar(128) not null`, `expires_at timestamptz not null`, `released_at timestamptz null`, `created_at timestamptz not null default now()`; unique `(provider, reference)`; index `(order_id, provider)`.

Checkout Session parameters, exactly: `mode: 'payment'`; `line_items: [{ quantity: 1, price_data: { currency: 'uah', unit_amount: totalUah, product_data: { name: 'Art Mento <orderNumber>' } } }]`; `client_reference_id: orderId`; `metadata: { orderId }`; `payment_intent_data: { metadata: { orderId } }`; `expires_at: Math.floor(holdUntil.getTime() / 1000)`; `success_url` and `cancel_url`: `${WEB_URL}/${locale}/order/${confirmationToken}?from=stripe`.

`verify` returns `null` for any event type other than `checkout.session.completed`, for `payment_status` other than `paid`, and when `metadata.orderId` is not a UUID. Otherwise: `eventId: event.id`, `orderId`, `reference: payment_intent id`, `paid: true`, `providerStatus: 'paid'`, `amountUah: amount_total`, `currency: currency.toUpperCase()`, `payload` limited to `{ session_id, payment_intent, amount_total, currency, payment_status }`. A bad signature raises `ValidationFailedError` (400).

- [ ] **Step 1: Write the failing tests.**
  - `stripe.rail.spec.ts` with a fake client: `start` calls `checkout.sessions.create` with exactly the parameters above and returns `{ method: 'stripe', url }`, and records an attempt; `release` calls `checkout.sessions.expire` for each open attempt, marks it released, and resolves even when `expire` rejects (logged); `verify` returns `null` for `payment_intent.succeeded`, for `payment_status: 'unpaid'`, and for missing metadata.
  - `api-env.schema.spec.ts`: `PAYMENT_METHODS=liqpay,stripe` without Stripe keys fails; with `sk_live_…` fails; with test keys passes.
  - `stripe-webhook.e2e-spec.ts` (app created with `rawBody: true`, Stripe enabled, fake `STRIPE_CLIENT` whose `webhooks` is the real `Stripe.webhooks` so signatures are real). Sign with `stripe.webhooks.generateTestHeaderString({ payload, secret })` and send the exact `payload` string with `content-type: application/json`:

```ts
it('pays the order on a signed checkout.session.completed', ...)   // 200; status 'paid'; payment_provider 'stripe'; stock_count down by 1
it('refuses a bad signature', ...)                                 // 400; status 'pending'; inbox 0
it('ignores a retried event', ...)                                 // same event twice → both 200; one inbox row
it('records a short amount as an exception', ...)                  // amount_total - 100 → 200; pending; exception 'amount_mismatch'
it('acknowledges an event it has no order for', ...)               // no metadata → 200; no inbox row
it('acknowledges other event types without acting', ...)           // payment_intent.succeeded → 200; no inbox row
```

  - `start-payment.e2e-spec.ts`, Stripe enabled with the fake client: starting Stripe returns its url and moves `reserved_until` to `now + 30 min`; starting Stripe twice expires the first session (fake `expire` called with the first id); starting LiqPay after Stripe expires the open session; Stripe is absent from `methods` and refused with 409 when the order was placed 31 minutes ago (set `placed_at` in SQL).

- [ ] **Step 2: Run** them — Expected: FAIL.

- [ ] **Step 3: Implement.** `pnpm --filter @art-mento/api add stripe@<latest> --save-exact`. `main.ts` creates the app with `{ rawBody: true }`. The controller reads `req.rawBody` (`RawBodyRequest<Request>`) and the `stripe-signature` header, calls `verify`, and either settles with provider `stripe` or returns `{ received: true }`. After a `paid` settlement from any rail, `SettlePaymentHandler` calls `release(orderId)` on every enabled rail, after commit, without failing the webhook. `.env.example` gains the two Stripe keys under the existing `# Payments` header, and `PAYMENT_METHODS=liqpay,stripe`.

- [ ] **Step 4: Run** all API unit tests, all e2e suites touched, both tsc commands — Expected: PASS.

- [ ] **Step 5: Commit** `feat(orders): pay by card through stripe checkout`

---

### Task 6: `/admin/payments`

**Files:**
- Create: `application/queries/payment-exceptions.query.ts`, `api/admin-payments.controller.ts`, `apps/api/test/admin-payments.e2e-spec.ts`, `apps/web/src/app/admin/payments/page.tsx`
- Modify: `packages/shared-types/src/orders/payment-methods.ts` (`PaymentExceptionView`), `orders.module.ts`, `apps/web/src/shared/admin/client.ts`, `apps/web/src/app/admin/layout.tsx`

**Interfaces:**
- Consumes: `PaymentExceptions.list` (Task 2).
- Produces: `GET /admin/payments/exceptions` behind `AdminGuard` → `PaymentExceptionView[]`, newest first, at most 100, where `PaymentExceptionView = { provider: string; reference: string; orderNumber: string | null; amountUah: number; currency: string; reason: 'order_not_pending' | 'amount_mismatch'; recordedAt: string }`; `listPaymentExceptions(adminId: string)` in the web admin client. Plan 2 adds crypto quotes to this page.

- [ ] **Step 1: Write the failing e2e** `admin-payments.e2e-spec.ts`: without an admin token → 401; with one, after a LiqPay callback on a cancelled order → one row with `reason: 'order_not_pending'`, the order's number, and `amountUah` equal to its total.

- [ ] **Step 2: Run** it — Expected: FAIL, 404.

- [ ] **Step 3: Implement** the query (joins `orders.order` for the number), the controller, the client call, the page (a table: when, provider, order, amount via `formatUah`, currency, reason, reference; empty state "No payments need attention."), and a "Payments" link in the admin nav.

- [ ] **Step 4: Run** the e2e, web tests, both tsc commands, `pnpm lint` — Expected: PASS.

- [ ] **Step 5: Commit** `feat(admin): list payments that need attention`

---

### Task 7: Stripe test-mode run and docs

**Files:**
- Modify: `docs/system-design.md` (payment confirmation flow: Stripe built, exceptions instead of 409, hold rules), `docs/backend-architecture.md` (rails list, webhook table)

- [ ] **Step 1: Run the full suites:** `pnpm test`, `pnpm --filter @art-mento/api test:e2e`, both tsc commands, `pnpm lint` — Expected: all green; paste the counts.

- [ ] **Step 2: Run it for real.** Postgres, Redis, MinIO up; API and web on explicit ports; `stripe listen --forward-to localhost:<api-port>/api/webhooks/stripe`, its `whsec_` in `.env`. Place an order, choose "Card (Stripe)", pay with `4242 4242 4242 4242`, return to the order page, and see it turn paid. Then pay with `4000 0025 0000 3155` (3-D Secure) on a second order. Then choose Stripe, go back, and choose LiqPay: the Stripe dashboard shows the first session expired. Record what was seen.

- [ ] **Step 3: Update the two docs** to match what was built.

- [ ] **Step 4: Commit** `docs: describe the stripe rail and payment exceptions`
