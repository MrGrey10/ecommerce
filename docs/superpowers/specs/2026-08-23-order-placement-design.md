# Order Placement — Design Spec

**Date:** 2026-08-23
**Project:** Art Mento
**Scope:** `orders` core context in the API, stock reservation in `inventory`, a LiqPay rail with a webhook inbox, a reservation sweep, and the `/checkout` and confirmation pages.

---

## 1. Decision

An order is one Postgres transaction. It reprices the cart, locks the stock rows it needs, reserves them, snapshots what was sold, and saves the order — or it does none of that. Everything after the commit rides the outbox.

Payment truth arrives by webhook, never by redirect. A buyer returning from LiqPay proves only that a browser came back; the order stays `pending` until a signature-verified webhook says otherwise.

This is the second slice of the checkout epic. The cart slice ended where reservations begin; this one begins there and ends at a paid order.

It is built as two plans, because it is long enough that one run would go unreviewed for too far. The first ends with an order that reserves stock and expires: the schema, the transaction, the sweep, the checkout form, and a confirmation page for an order nobody can pay yet. The second adds the rail: the gateway port, the LiqPay adapter, the webhook inbox, and the transition to `paid` that turns reservations into decrements. The seam is the payment boundary, so the first plan ships something green and demonstrable on its own.

```
apps/web (Next.js 16)                        apps/api (NestJS 11)
  /checkout ───────────┐
  confirmation page ───┤
                       ▼
  /api/orders     ──────────────▶ POST /orders        (x-cart-session)
  /api/orders/[token] ──────────▶ GET  /orders/by-token/:token
                                          │
                                  cart.publicApi.read / clear
                                  catalog.publicApi.snapshotLines
                                  inventory.publicApi.reserve
                                          │
                                  Postgres: orders.order, order_line,
                                            order_event, processed_event
                                            inventory.reservation
                                          │
  liqpay.ua ◀── auto-submitted form ──────┘
      └──▶ POST /webhooks/liqpay ─▶ inbox ─▶ order.pay() ─▶ stock decremented
```

Why the cart is read server-side rather than submitted: a client that names its own prices names its own total. The buyer sends what they were shown; the server recomputes and refuses if the two disagree.

---

## 2. What an order holds

New `orders` schema. Money is integer kopiyky throughout.

`orders.order` — `order_number` (`AM-2026-0001`, unique), `status`, `channel`, `currency`, `subtotal_uah`, `shipping_uah`, `total_uah`, `delivery_method`, `delivery_address`, `customer_name`, `customer_phone`, `customer_email`, `idempotency_key`, `confirmation_token`, `payment_provider`, `payment_reference`, `reserved_until`, `placed_at`.

`orders.order_line` — `sku`, `quantity`, `unit_price_uah`, `line_total_uah`, `spec_snapshot`.

`channel` records where the order came from and is `checkout` for every order in this slice. It exists now because one-click orders are a later slice and will write `one_click`, and adding the column later would mean backfilling every row placed before it.

`orders.order_event` — `from_status`, `to_status`, `actor`, `reason`. Every transition appends one. Operators need this when a buyer complains.

`orders.processed_event` — `(provider, event_id)`, unique. The webhook inbox. `docs/backend-architecture.md` called this `processed_events` and `docs/system-design.md` called it `processed_webhook_events`; this name settles it, and both documents are corrected to match. The table arrives with the second plan, beside the rail that needs it, and holds `order_id`, `status`, `amount_uah`, `received_at` and the raw payload, because a payment dispute is argued from what the provider actually sent. Its `event_id` is `payment_id:status`, not `payment_id` alone: LiqPay reuses one payment id across a `success` and a later `reversed`, and an inbox keyed on the id alone would swallow the reversal as a duplicate.

`inventory.reservation` — `order_id`, `sku`, `quantity`. The `reserved_count` column on `inventory.stock_item` has existed since the catalog slice and nothing has written it until now. It stays the fast counter the cart reads; the reservation rows are the record of who holds what, so the sweep gives back exactly what was taken rather than inferring it from orders.

Expiry lives on the order as `reserved_until`, not on each reservation row. One order expires as a unit, and a per-row copy of the same instant is a second place for it to be wrong.

Indexes: unique `order_number`, unique `confirmation_token`, partial unique `idempotency_key`, and `(status, reserved_until)` for the sweep.

**The snapshot.** `spec_snapshot` holds проба, weight, size, metal and colour, the stones with their certificates, and the assay mark, because ПКМУ №460 requires them on a sale document. An order never reads live catalog data again — a variant edited or unpublished next week must not change what a buyer was sold.

`CartCatalogLine` does not carry those fields, so `catalog.publicApi` gains `snapshotLines(skus)` beside `pricedLines`. Pricing a cart and recording a sale need different things, and pretending otherwise would grow the cart's read for no one's benefit.

---

## 3. What an endpoint returns

```ts
type OrderStatus =
  | 'pending' | 'paid' | 'in_production'
  | 'shipped' | 'delivered' | 'cancelled' | 'refunded';

type DeliveryMethod = 'nova-poshta-branch' | 'nova-poshta-courier' | 'ukrposhta';

interface OrderLineView {
  sku: string;
  slug: string;
  name: LocalizedString;
  metalColor: 'white' | 'yellow' | 'red';
  size?: string | null;
  quantity: number;
  unitPriceUah: number;
  lineTotalUah: number;
}

interface OrderView {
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

interface PaymentHandoff {
  provider: 'liqpay';
  url: string;
  data: string;
  signature: string;
}

interface PlacedOrder {
  order: OrderView;
  confirmationToken: string;
  payment: PaymentHandoff | null;
}

interface OrderByToken {
  order: OrderView;
  payment: PaymentHandoff | null;
}
```

`confirmationToken` is returned once, when the order is placed. Reading an order back by token does not echo it.

`PlacedOrder.payment` is nullable for the same reason `OrderByToken.payment` is: a replayed idempotency key returns the order that key already named, and if the sweep has since cancelled it for a missed payment, there is no hand-off left to give the buyer.

`GET /orders/by-token/:token` answers `OrderByToken` rather than the view alone, and its `payment` is minted afresh on every read: non-null while the order is `pending` and its hold has not run out, `null` otherwise. The signature is deterministic over the order, so nothing is stored to make this work. A buyer who closed the LiqPay tab, or came back without paying, reloads the confirmation page and pays again — and once the sweep has cancelled the order the field is `null`, which is what stops them.

Delivery methods and their prices are constants in `@art-mento/shared-types`, so the form offers exactly what the server will charge. The API recomputes the shipping cost from the method and ignores any figure the client sends.

---

## 4. Rules

- **Prices are confirmed, not quoted.** The form submits the total it displayed. Placement reprices every line from the catalog and refuses with `PRICE_CHANGED` when they differ. The cart flags a changed price and stays open; here the buyer is committing, so a stale price is a refusal.
- **A refused price re-renders the checkout in place.** The error carries `details.lines` as `{ sku, wasUah, nowUah }`, so the page updates the affected lines and the total where the buyer is standing, keeps every field they filled in, and asks them to confirm again. Sending them back to the cart would be honest and would also throw away their address. The frontend reads the code and the details, never the message text.
- **A refused attempt leaves no trace, so the same idempotency key stands.** The key is recorded only with an order that committed. A buyer who confirms again after a price change reuses the key from the form they are still looking at, and it will still dedupe a genuine double submit afterwards.
- **Stock is reserved, never oversold.** Rows are locked in sorted `sku` order — two concurrent placements that share a sku take the same lock in the same order, so neither deadlocks. A line short of `stock_count − reserved_count` fails the whole order with `STOCK_INSUFFICIENT`; nothing partial is ever saved.
- **A made-to-order line reserves nothing.** It has no stock to hold, and holding zero would make the sweep release zero.
- **One submit, one order.** The checkout form carries an idempotency key minted when it loads. A repeat — a double click, or a retry after a dropped connection — returns the first order rather than placing a second.
- **The order is the record.** After commit the cart is cleared through `cart.publicApi.clear`. The facade the cart slice built for exactly this has had no caller until now.
- **Reservations expire in fifteen minutes.** A sweep releases them and moves the order `pending → cancelled` with reason `reservation expired`. Stock that a vanished buyer is holding is stock nobody can buy.
- **The webhook is the truth, and it is checked twice.** The signature proves LiqPay sent it. The amount and currency are then checked against the order, because a valid signature on a smaller amount is still an underpayment.
- **A repeated webhook does nothing.** The order is loaded and locked first, because `processed_event.order_id` is a foreign key into it and needs a row to point at; the event id then goes into the inbox, and a unique violation answers `200` and stops before anything pays.
- **Money crosses one boundary.** LiqPay wants hryvnias as a decimal; this system holds integer kopiyky. The adapter formats the string by integer division and remainder, never through a float, and nothing outside the adapter sees hryvnias.
- **The hand-off is re-minted, never stored.** The LiqPay payload and its signature are a pure function of the order, so both placement and every read of the confirmation page compute them again. Storing them would add a second copy of the total to keep in step with the first.
- **LiqPay is told the order's uuid, not its number.** `order_id` on the provider's side is our primary key. The order number is guessable and authorises nothing, and it is the string an operator reads aloud; neither belongs in a payment reference a stranger can try.
- **The page polls, and still infers nothing.** After the redirect the confirmation page asks the API for the order every three seconds while it is `pending` and the hold is live, and stops on `paid`, on `cancelled`, or after two minutes. What it renders is the status the API returned. The redirect never colours it.
- **Order numbers are guessable, so they do not authorise anything.** The confirmation page is addressed by an opaque `confirmation_token`. Guest lookup by number and phone is a later slice, and rate limited when it arrives.
- **Personal data stops at the `orders` schema.** Phone, name and address never enter content, media metadata or analytics.

---

## 5. Contexts and files

**New — `apps/api/src/contexts/orders/`** (core context, so full layers, per `docs/backend-architecture.md`)

- `domain/entities/order.aggregate.ts` — `create`, `pay`, `cancel`, and a private transition whitelist. The whitelist encodes the whole documented flow (`pending → paid → in_production → shipped → delivered`, `cancelled` from `pending`, `refunded` from `paid`, `in_production` or `delivered`) because it is a table and refusing a move is the point; only `pay` and `cancel` get commands in this slice, and the rest arrive with the operator screens that call them.
- `domain/value-objects/order-number.vo.ts`, `money.vo.ts`, `phone.vo.ts`
- `domain/ports/payment-gateway.port.ts` — `checkout(order)`, `verify(payload)`
- `domain/repositories/order.repository.ts` — interface only
- `domain/errors/price-changed.error.ts`, `invalid-transition.error.ts`
- `application/commands/place-order.handler.ts`, `confirm-payment.handler.ts`
- `application/queries/get-order-by-token.query.ts` — plain SQL, no aggregate
- `application/jobs/release-expired-reservations.job.ts`
- `infrastructure/db/` — entity, repository, mapper
- `infrastructure/adapters/liqpay/` — the gateway, its signature builder, its amount formatter
- `api/orders.controller.ts`, `api/liqpay-webhook.controller.ts`, `dto/`
- `orders.module.ts`, `public-api.ts`

**Modified**

- `apps/api/src/contexts/inventory/public-api.ts` — `reserve`, `release`, `commit`
- `apps/api/src/contexts/catalog/public-api.ts` — `snapshotLines`
- `apps/api/src/migrations/` — two migrations: the `orders` schema with `inventory.reservation` in the first plan, then `orders.processed_event` in the second
- `apps/api/src/system/config/api-env.schema.ts` and `.env.example` — `LIQPAY_PUBLIC_KEY`, `LIQPAY_PRIVATE_KEY`, `LIQPAY_SANDBOX`
- `packages/shared-types/src/orders/` — the contracts above, the delivery constants, `placeOrderInputSchema`

**New — `apps/web/src/`**

- `app/[locale]/(checkout)/checkout/page.tsx`, `.../order/[token]/page.tsx`
- `app/api/orders/route.ts`, `app/api/orders/[token]/route.ts` — proxy, session forwarded, API host private
- `shared/api/orders.ts` — server-only client
- `features/checkout/ui/` — the form, the delivery picker, the auto-submitting LiqPay hand-off, the confirmation panel and the poll that watches a pending order settle
- `messages/{uk,en}.json` — a `checkout` namespace in both

The existing `DomainErrorFilter` already maps `PRICE_CHANGED` and `STOCK_INSUFFICIENT` to `409`, so error plumbing needs no change.

---

## 6. Errors

| Case | Status | Code |
|---|---|---|
| malformed body, missing phone, unknown delivery method | 400 | `VALIDATION_FAILED` |
| empty cart at placement | 400 | `VALIDATION_FAILED` |
| a line's price moved since the form was shown | 409 | `PRICE_CHANGED` |
| a line short of available stock | 409 | `STOCK_INSUFFICIENT` |
| a sku unknown or no longer published | 404 | `NOT_FOUND` |
| repeated idempotency key | 200 | the first order, unchanged |
| forged or unparseable webhook signature | 400 | `VALIDATION_FAILED` |
| webhook event already processed | 200 | no change |
| webhook amount or currency disagrees with the order | 409 | `CONFLICT` |
| unknown confirmation token | 404 | `NOT_FOUND` |
| Redis or Postgres unreachable | 503 | `SERVICE_UNAVAILABLE` |

A payment that arrives after the sweep cancelled the order is refused by the transition whitelist and logged with the order number. Refunds are out of scope, so an operator resolves it.

---

## 7. Testing

Test first, per the working agreement.

**Pure, no infrastructure:** the transition whitelist, including every move it must refuse; order-number generation across a year boundary; totals over several lines plus shipping; the kopiyky-to-hryvnia string, including an amount whose remainder needs a leading zero; the LiqPay signature against a published fixture.

**E2e against real Postgres and Redis:** a placed order reserving stock, snapshotting its lines and clearing the cart; a made-to-order line reserving nothing; a short line failing the whole order with nothing saved; a moved price refused with `PRICE_CHANGED`; a repeated idempotency key returning the first order; two concurrent placements for the last unit, where exactly one wins; a valid webhook paying the order and turning the reservation into a decrement; the same webhook twice changing nothing; a forged signature rejected; an underpaying webhook refused; the sweep releasing stock and cancelling the order; a webhook arriving after that cancellation being refused; a read by token carrying a hand-off while the order is pending and `null` once it is cancelled.

**Web:** the form refusing a missing phone and forwarding the session; a `PRICE_CHANGED` response re-rendering the affected lines and the new total in place, keeping the filled-in fields, and requiring a second confirm; confirming again with the same idempotency key succeeding; the confirmation page showing awaiting-payment on a `pending` order and never inferring payment from the redirect; its poll stopping the moment the order reads `paid`, and stopping too when the hold has run out.

**By hand:** a sandbox payment end to end — place an order, pay on LiqPay's page, watch the webhook land and the order turn `paid` with stock decremented, and the confirmation page follow it without a reload. LiqPay posts to a public address, so this needs sandbox keys and a tunnel to the local API; `localhost` is not reachable from their side. Then abandon one and watch the sweep give the stock back, and the pay-again button disappear with it.

---

## 8. Out of scope

Stripe and NOWPayments; carrier quote APIs and real shipping prices; confirmation emails; one-click orders; guest order tracking; `/admin` order screens; accounts, and therefore attaching past guest orders to a user; refunds, and cancellation by a buyer.

The cart's read-modify-write still has no compare-and-set. The idempotency key closes the risk that made it matter — two orders from one cart — so a lost concurrent add stays a cart-level annoyance and waits for the port to be reshaped.

---

## 9. Related

[[system-design]] · [[backend-architecture]] · [[frontend-architecture]] · [[catalog-data-model]] · [[site-map]] · [[2026-08-22-cart-design]]
