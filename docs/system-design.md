# System Design

> **Decision:** one data plane, two contexts. Our own CMS lives in the API next to money, in the same PostgreSQL. Next.js reads content at build time and stock at request time. Payment is confirmed only by verified webhooks.

## Context

The shop must stay fast and crawlable. At the same time it handles real stock of unique physical items and three payment rails. This document shows how the parts talk, what happens in each flow, and what happens when something breaks.

## Topology

```
                         Cloudflare (DNS, CDN, TLS, WAF)
                                    │
                          Caddy (reverse proxy, one VPS)
                    ┌───────────────┴───────────────┐
              Next.js 16 (web)                NestJS 11 (api)
              ├─ /admin ─── editor UI ───────▶├─ PostgreSQL 16  content, orders, stock, users
              ├─ content REST (build time) ──▶├─ Redis 7        carts, sessions, quote cache
              ├─ /api/revalidate ◀ publish ───┤  Cloudflare R2   photos, certificates
              └─ commerce REST ──────────────▶└─ external: Stripe · LiqPay · crypto (planned)
                                                             Nova Poshta · Укрпошта · EasyPost
                                                             Resend (email)
```

Content and commerce are separate contexts in one process and one database. `content` owns the document and the variant list, `inventory` owns stock, `orders` owns money. They talk through facades, never through each other's tables. A publish creates the missing `stockItem` rows in the same transaction, so cart checks are a local query and there is nothing to sync.

## Flow: browse and filter

The category page is prebuilt (SSG with hourly ISR) from the content API. Filter values and counts come from the same query at build time. If the buyer picks one or two filters that exist as a `facetLanding` document, we navigate to a static path. Anything else becomes a server-rendered query page.

Stock badges on cards come from build time and can be up to one hour old. This is on purpose. Cards show "у наявності" only when stock is clearly above zero. Exact stock is shown on the product page.

## Flow: product page to cart

1. The page renders statically: gallery, local text, spec block (metal, проба, вага, stones, certificate), variant list, price.
2. On load, one client call asks for live stock for all SKUs of the group. Sold-out combinations become disabled in the picker.
3. If engraving is on, we draw the buyer's text over the product image at `previewAnchor`. We check length against `maxChars` and allow only permitted characters.
4. Add to cart sends `{ sku, quantity }`. Adding a `sku` already in the cart raises that line's quantity instead of repeating it. The stored line keeps the price it was added at, and every read prices the cart again from the live catalog rows, so the answer is always the whole cart at today's prices.

The cart lives in Redis for 7 days. Guests are keyed by an opaque session that the web app mints in an httpOnly cookie and forwards to the API as a header, so the id never reaches page JavaScript. Merging a guest cart into an account on login is planned, and waits on the `users` context.

The cart holds no stock. Nothing is reserved while an item sits in a cart, so two buyers can both hold the last ring and the first to place an order gets it. That makes a cart read a report, not a gate. A price that moved since the line was added comes back as a flag on the line: the new price is what is charged, the buyer is told it changed, and checkout stays open. A quantity above what is left keeps the quantity the buyer typed, says how many are left, and closes checkout until they fix it — the cart is only ready when no line is short or gone. Reservations arrive later, with order placement, in the same transaction as the order.

## Flow: checkout

```
cart → contact (phone required, email optional) → address
     → shipping quote (carriers by country) → confirm
     → order created (pending) and stock reserved → it waits
     → the buyer picks a method on the order page (LiqPay or Stripe card)
     → a verified webhook pays it → stock decremented
```

LiqPay and Stripe card payments are built; crypto is planned, self-custody on Base Sepolia and Sui testnet first. Placement reserves stock and leaves the order `pending`. The buyer then picks a method on the order page, which calls `POST /orders/by-token/:token/payment`, and a method is offered only while the order is `pending` with a live hold and the rail's hold still fits inside the one-hour cap. A signature-verified webhook, not the redirect that brings the buyer back, is what moves the order from `pending` to `paid` — see Flow: payment confirmation below. Until it arrives, the sweep is the only other thing that moves an order out of `pending`.

The hold starts at fifteen minutes. Choosing a rail can extend it, but never past one hour after placement, so a buyer cannot keep a unique ring off the shelf by switching methods. The Stripe rail asks for a 31-minute hold because Stripe only accepts a Checkout Session that lasts at least 30 minutes from creation, and the extra minute is margin. Choosing a method again expires the open Stripe session, and so does a payment by any rail. That narrows double payment but cannot rule it out, so a second payment becomes a payment exception for the owner to resolve.

Order creation is one Postgres transaction. Check prices against the total the buyer was shown and refuse a stale one with `PRICE_CHANGED`, lock each `sku` row in sku order, check `stockCount − reservedCount`, insert reservations, insert the order with a `specSnapshot` per line, generate `orderNumber` like `AM-2026-0001`. The snapshot holds проба, weight, size, stones and certificate, because ПКМУ №460 requires them on sale documents. The cart lives in Redis and cannot join the transaction, so it is read before the transaction opens and cleared only after it commits.

The buyer gets a `confirmationToken` back once and reads the order at `/order/{token}`. An order number identifies, it does not authorise.

Ukraine gets Nova Poshta and Укрпошта, and can pay by LiqPay, card, crypto or cash on delivery. Other countries get EasyPost carriers and prepaid only, by Stripe or crypto. Cash on delivery skips the payment wait and goes to `in_production`.

## Flow: payment confirmation

The redirect back from a provider is a hint, not proof, so the confirmation page does not trust it: it polls the API for the order every few seconds while the order is `pending`, and stops once it reads `paid` or `cancelled`. Truth arrives at `/webhooks/liqpay` or `/webhooks/stripe`, both handled by one `SettlePaymentHandler`. We check the signature first; for Stripe that means verifying the raw request body, and only `checkout.session.completed` can pay. Then we insert the provider and event id into `orders.processed_event`, keyed `payment_id:status` so a later `reversed` on a payment does not get swallowed as a repeat of the `success` before it; a unique index blocks a genuine duplicate. Loading the order for this takes a pessimistic write lock, the same lock the reservation sweep takes. `wait_accept` means LiqPay is holding funds for a shop it has not finished verifying, not that the money is ours to collect, so it is recorded in the inbox and answered with `200` without paying the order; only `success` and `sandbox` do that. LiqPay's normal two-stage notification for one payment — `wait_accept` then `success` — is therefore two distinct events, the first inert and the second the one that pays, rather than a race the write lock has to arbitrate. Once a paying event lands for a pending order whose total matches the payment, the order moves from `pending` to `paid` and reservations turn into real stock decrements: stock leaves the pool on payment, not at placement. An `order.paid` event reaches the outbox, but nothing drains it yet — confirmation emails and the operator notice are not built, so a paid order sits silent until that consumer exists.

A verified payment that cannot pay its order — the order is no longer `pending`, or the amount or currency differs from the total, or no such order exists — does not pay it and is not rolled back. It is written to `orders.payment_exception` with the reason `order_not_pending`, `amount_mismatch` or `order_unknown` (the last has a null `order_id` and keeps the claimed id in `payload.orderId`), logged as an error, and answered with `200` so the provider stops retrying; an operator resolves it from `/admin/payments`. LiqPay used to answer `409` here, which only made it retry a payment that would never fit. Refunds are out of scope. A repeated webhook does nothing and returns `200`. If payment never arrives, a sweep job releases the reservations and stock returns to the pool. That sweep is built and runs every minute: it finds pending orders whose `reservedUntil` has passed (fifteen minutes after placement, extendable up to sixty), gives the stock back, and cancels them with `reservation expired` against the actor `sweep`.

## Flow: one-click buy

Phone number and one variant. No address, no payment. We create a `pending` order with `channel: 'one_click'` and reserve stock, so the item is held while an operator calls back. Abandoned one-click orders expire in the same sweep. This is the strongest mobile flow in the Ukrainian market and the cheapest to build, so it is in v1.

## Flow: guest order tracking

No account needed. The buyer enters `orderNumber` and phone at `/order/track`. The endpoint is rate limited per IP and per phone. It returns status, carrier tracking number and line items. If the buyer later registers with the same phone, old guest orders attach to the account.

## Flow: content publish

The editor works in `/admin`. Saving writes a revision; publishing swaps the live revision, creates any missing `stockItem` rows and emits `content.published` — all in one transaction. The outbox worker then calls `/api/revalidate` with a bearer secret, and we revalidate the `product:{slug}` and `catalog` tags, so affected static pages rebuild on the next request. The worker retries until it gets a `200`, and the endpoint is safe to call twice.

Before publishing, the editor opens the draft through Next.js draft mode with a signed preview token. Drafts are never visible to storefront queries.

## What happens when something breaks

| Broken part | Behaviour | Reason |
|---|---|---|
| API content routes | cached static pages keep working. `/admin` is down and no page can rebuild | content is already built. No reason to lose a sale |
| Cloudflare R2 | pages render, photos fall back to the `lqip` blur and alt text | a page without photos still sells better than an error |
| API | catalog still browsable. Cart and checkout show a maintenance message | never pretend an order succeeded |
| PostgreSQL | commerce and content routes return `503`. Browsing static pages works | no order without a saved record |
| Redis | the cart answers `503`, the page says it is unavailable and checkout is blocked. Browsing keeps working | a lost cart is better than a wrong price |
| Payment provider | that method is hidden, others stay. Pending orders wait for the webhook | reduce the menu, not the flow |
| Carrier API | reuse a cached quote, else use a flat fallback rate marked for operator review | never block checkout on a third party |
| Resend | email is queued and retried. Order state is not affected | email is not the transaction |

All of these paths are logged to Sentry with the order number when we have one.

## Rules across the system

- **Money:** integer kopiyky, UAH base. NBU rate cached one hour for display and for charges abroad. No floats.
- **Repeat safety:** every external callback and every job can run twice without harm.
- **Snapshots:** orders never read live catalog data.
- **Rate limits:** order creation, one-click, order tracking and the custom order form are limited per IP and per phone.
- **Personal data:** phone and address live only in the `orders` and `users` schemas. They never enter content, media metadata or analytics events.
- **Audit:** every order transition writes an `OrderEvent` with actor and reason.

## Observability

Caddy generates an `x-request-id` for every request, and both apps log it. Order logs also carry `orderNumber`. Sentry receives web and api errors with the same id, so one customer complaint maps to one trace.

Business events worth alerting on: order created, payment confirmed, payment failed, reservation expired, carrier fallback rate used, webhook signature rejected, catalog copy out of sync. Better Stack watches `/health` and the nightly backup heartbeat.

## Trade-offs

- One database means content and orders share a failure surface and a backup. We accept it: a lost publish webhook and a nightly drift check were the worse trade. `sku` is still the join key between contexts, but it is now enforced inside one transaction.
- Owning the editor is real work: variant grid, localized fields, Lexical editor, media library. That cost buys no vendor, no per-seat bill and no content export project later.
- Static-first rendering with live stock is a deliberate trade: list badges can be old, product page and checkout are exact.
- Reservations hide stock while a checkout is abandoned. The sweep interval, 15 minutes, is the knob we tune.

## Related

[[backend-architecture]] · [[frontend-architecture]] · [[catalog-data-model]] · [[deployment-platform]]
