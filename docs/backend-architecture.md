# Backend Architecture

> **Decision:** one NestJS 11 application, split into bounded contexts. Ports and adapters where we talk to the outside world. Tactical DDD (aggregate, value object, domain event) only in the two contexts that own money and stock. PostgreSQL 16, Redis 7, TypeORM.

## Context

The backend holds all our data: catalog content and money. We run our own CMS, so the `content` context is part of this application and Next.js reads it over REST, see [[catalog-data-model]]. The rest needs real transactions: carts, stock reservation, orders, three payment providers, three carriers.

Traffic is small: a few hundred items, a few thousand orders per year. Our risk is not throughput. Our risk is a wrong price, a double-sold ring, or a lost payment webhook. We pick patterns that fight those three risks and skip patterns that only pay off in a large team.

## Stack

| Area | Pick |
|---|---|
| Framework | NestJS 11 (TypeScript, DI, modules) |
| Shape | one modular monolith, one container. No microservices |
| Database | PostgreSQL 16, TypeORM 0.3, migrations only. `synchronize` always off |
| Cache, sessions, carts | Redis 7 |
| Validation | Zod everywhere: the shared contracts validate request bodies at the edge, and env and event payloads too. One schema per shape, shared with the web forms, beats a second validator at the same edge |
| Config | `@nestjs/config` plus `apiEnvSchema.parse(process.env)` at boot |
| Tests | Jest unit tests, supertest e2e, written first |
| Auth | `/admin` signs in against the web app, which sets an httpOnly session cookie and mints a one-minute API token per request, carrying `aud: api`. The API accepts only that audience, and only within two minutes of issue, so the session cookie is useless as a bearer. No NextAuth in the tree |

## Patterns we adopt

| Pattern | Where | Why here |
|---|---|---|
| Modular Monolith | `apps/api/src/contexts/*` | one deploy, local transactions, no distributed sagas |
| Bounded Context | `contexts/<ctx>/` — own tables, own language | keeps `orders` language out of `shipping` |
| Facade | `contexts/<ctx>/public-api.ts` | one entry point per context. Nothing else is importable |
| Ports and Adapters | `domain/ports/*` with `infrastructure/adapters/*` | 3 payment providers and 3 carriers. This is the natural shape |
| Dependency Inversion + DI tokens | `IPaymentGateway` in domain, `StripeGateway` in infra, `Symbol('PAYMENT_GATEWAY')` in `*.di.ts` | swap a provider without touching order logic |
| Aggregate Root | `Order`, `StockItem` | all invariants in one place: status flow, totals, reserved counts |
| Factory | `Order.create()` / `Order.restore()` | an order can never exist in an invalid state |
| Value Object | `Money`, `Sku`, `OrderNumber`, `Phone`, `Fineness` | money bugs and phone formats are our real bugs |
| Domain Event | `domain/events/*.event.ts` with a Zod schema | `order.paid` reaches the outbox on every payment. No consumer reads it yet, so it will drive email, admin notice, analytics |
| Repository | port in `domain/repositories/`, TypeORM code in `infrastructure/db/` | domain tests need no database |
| Data Mapper | `infrastructure/db/mappers/*.mapper.ts` | ORM entity is not the domain object |
| Domain Service | `domain/services/` | rules that span aggregates, e.g. carrier choice by country |
| Domain Error + codes | `domain/errors/` plus codes in `common/` | one error format for the whole API |
| Unit of Work | `dataSource.transaction(...)` around a command handler's body | order plus reservations commit together or not at all. An explicit callback keeps the boundary visible at the call site; a decorator would hide it in an AsyncLocalStorage context |
| Command / Query split | `application/commands/` vs `application/queries/` | writes go through the domain. Reads may query SQL directly |
| Transactional Outbox | `outbox` table, `OutboxPublisher` worker | a payment webhook must never lose the confirmation email |
| Inbox / Idempotent Consumer | `orders.processed_event` table, dedupe by provider and event id | providers retry. Handlers must be safe to run twice |
| Publish–Subscribe | `@OnDomainEvent` on top of Nest EventEmitter | contexts react without importing each other |
| Cache-Aside | `NbuRateCache`, `ShippingQuoteCache` | ask Redis, on miss compute and store |
| Graceful Degradation | carrier and provider adapters | one broken carrier must not block checkout |
| Soft Delete | `status: active / removed` | orders and users are never physically deleted |
| Optimistic Uniqueness | partial unique index plus `isUniqueViolation` → domain error | order number, event id, one active reservation per line |
| Schema-First Config | Zod env schema at boot | a missing key fails at start, not during checkout |
| Feature Flags | `system/feature-flags/` | hide a payment method or one-click without a deploy |
| Anti-Corruption Layer | `infrastructure/adapters/r2/*`, `adapters/{stripe,liqpay,nova-poshta}/*` | provider field names never leak into our domain |

## Patterns we skip, and why

| Pattern | Decision |
|---|---|
| CommandBus / QueryBus (Mediator, `@nestjs/cqrs`) | **Skip.** We keep the command and query folder split, but handlers are injected directly. With about 30 endpoints a bus only adds indirection and worse stack traces. |
| Template Method `BaseCommandHandler.executeWithPermission()` | **Skip.** It exists to serve the bus. We use a Nest guard for permission and a transaction decorator instead. |
| Policy objects for permissions | **Skip for now.** We have two roles, `customer` and `admin`. A guard is enough. Revisit if roles reach four. |
| Deferred Command / Approval Queue | **Skip.** No approval workflow in scope. Nobody approves another user's action. |
| BFF contexts (`bff`, `bff-mobile`) | **Skip.** Next.js Server Components are already our BFF, see [[frontend-architecture]]. A second one would duplicate it. |
| Hexagonal layers in every context | **Skip.** Only integration-heavy contexts get ports and adapters. CRUD contexts stay a service plus a repository. |
| Full tactical DDD everywhere | **Skip.** Aggregates and value objects only in `orders` and `inventory`. Elsewhere they are ceremony. |
| Code generation as contract (`gen:permissions`) | **Skip.** `packages/shared-types` already holds shared contracts. Optional later: generate error codes into it. |
| `createContextRuntime()` composition factory | **Skip.** Nest modules already compose a context. |
| 15 contexts | **Skip.** We need the eleven above, and only `content`, `inventory`, `catalog` and `cart` exist so far. More boundaries than domains is a cost, not a design. |
| Per-handler consistency flag | **Skip.** We write the rule down instead: same-transaction work is immediate, everything else goes through the outbox. |

## Context map

| Context | Kind | Owns |
|---|---|---|
| `orders` | **core** | order aggregate, status flow, order number, guest lookup, payment confirmation. Placement, the reservation hold, the per-transition audit trail, payment method choice, the LiqPay and Stripe rails behind one `PaymentRail` port, the shared `SettlePaymentHandler` and the `payment_exception` record are built; crypto is planned |
| `inventory` | **core** | stock per sku, reservations, release job |
| `payments` | integration | crypto (self-custody on Base Sepolia and Sui testnet), cash on delivery. Still unbuilt; LiqPay and Stripe shipped inside `orders` instead |
| `shipping` | integration | Nova Poshta, Укрпошта, EasyPost adapters, quote cache |
| `content` | supporting | product documents, variants, collections, media assets, revisions, publish. Facet landings, guides and redirects are planned |
| `catalog` | supporting | storefront read model over content plus stock: price checks, availability, filter facets |
| `cart` | supporting | Redis cart under an opaque guest session, seven day TTL, stored lines priced from the catalog on every read. Merge on login is planned |
| `notifications` | supporting | email through Resend, `uk` and `en` templates |
| `users` | supporting | profile, addresses, roles |
| `quotes` | supporting | custom order and corporate requests |
| `admin` | supporting | order management and stats, role guard |

Cross-context rule: a context imports another context only through its `public-api.ts`, or it reacts to a domain event. Never a direct entity or repository import. Code review is the only guard today; the ESLint `no-restricted-imports` rule that should enforce it is not wired yet.

## Folder shape

Core context, full layers:

```
contexts/orders/
  public-api.ts                 exported services, DTOs, event types
  orders.module.ts  orders.di.ts
  domain/
    entities/order.aggregate.ts       create(), pay(), ship(), cancel()
    value-objects/money.vo.ts  order-number.vo.ts  phone.vo.ts
    events/order-created.event.ts  order-paid.event.ts
    ports/payment-gateway.port.ts  stock-reserver.port.ts
    repositories/order.repository.ts  (interface only)
    services/shipping-selection.service.ts
    errors/price-changed.error.ts  invalid-transition.error.ts
  application/
    commands/place-order.handler.ts  confirm-payment.handler.ts
    queries/get-order-by-number.query.ts   (plain SQL, no aggregate)
  infrastructure/
    db/order.entity.ts  order.repository.ts  mappers/order.mapper.ts
    adapters/                                  (only if this context calls outside)
  api/orders.controller.ts  dto/
```

Supporting contexts stay flat: `public-api.ts`, `<ctx>.module.ts`, one service, one entity, one controller, `dto/`. No `domain/` folder, no mappers. `cart` is the one exception, and a small one: its store is a port in `domain/ports/` with a Redis adapter in `infrastructure/`, so the pricing rules can be tested without Redis.

## How a write flows

```
POST /orders
  → controller validates DTO
  → PlaceOrderHandler inside one transaction (@Transactional)
      → catalog.publicApi.checkPrices(lines)        reads content variants → PRICE_CHANGED
      → inventory.publicApi.reserve(lines)          lock rows, check stock
      → Order.create(...)                           builds order number, totals, snapshots
      → orderRepository.save(order)
      → outbox.add(order.pullEvents())              same transaction
  → commit
  → OutboxPublisher (worker) emits order.created
      → notifications, admin notice, analytics react
```

Everything that must be atomic sits in the transaction. Everything else happens after commit, driven by the outbox. This is why we do not need a per-handler consistency flag.

## Order aggregate

```ts
class Order extends AggregateRoot {
  static create(props: NewOrderProps): Order        // validates, generates OrderNumber, raises OrderCreated
  pay(payment: PaymentResult): void                 // pending → paid, raises OrderPaid
  markInProduction(): void
  ship(tracking: TrackingNumber): void
  cancel(reason: string): void
  private assertTransition(to: OrderStatus): void   // whitelist. Wrong move throws InvalidTransitionError
}
```

Allowed moves are a whitelist inside the aggregate: `pending → paid → in_production → shipped → delivered`, with `cancelled` from `pending`, and `refunded` from `paid`, `in_production` or `delivered`. The full diagram is in [[system-design]].

Every move appends an `OrderEvent` row: actor, time, from, to, reason. Operators need this when a buyer complains.

## Webhooks: order first, then inbox

1. Verify the signature before parsing: LiqPay SHA1, Stripe `constructEvent` over the raw body with `STRIPE_WEBHOOK_SECRET`. Crypto will confirm from chain data instead of a signature once that rail is built.
2. Load the order aggregate. `OrderRepository.findById` takes a pessimistic write lock to do this, the same lock the reservation sweep takes. The order is loaded before the inbox row is written because `processed_event.order_id` is a foreign key into it and needs a row to point at.
3. Insert the provider and event id into `orders.processed_event`, keyed `payment_id:status` rather than `payment_id` alone, so LiqPay reusing one payment id across a `success` and a later `reversed` does not swallow the reversal as a repeat. A unique index makes a genuine repeat a no-op that returns `200`, before anything pays. A `wait_accept` status is recorded here but does not pay the order — LiqPay is still holding funds for a shop it has not finished verifying — so LiqPay's normal two-stage notification for one payment, `wait_accept` then `success`, reaches `order.pay` only once, from the `success` callback.
4. Check the order can take the payment. If it is not `pending`, or the amount or currency differs from the order total, write a row to `orders.payment_exception` instead, keep the transaction, and answer `200`; nothing answers `409`. Otherwise call `order.pay(...)`, save, write outbox rows. One transaction with the load and the inbox insert above. The outbox worker would send the email and notify the operator after commit, once that consumer exists. Today `OutboxPublisher.drain` only serves `content.published`, so an `order.paid` row is written and waits.

The redirect back from a provider is only a hint. The webhook is the truth.

## Error format

```json
{ "error": { "code": "STOCK_INSUFFICIENT", "message": "…", "details": { "sku": "119232720201" } } }
```

Domain errors carry the code. A global filter maps them to HTTP status. Codes are a closed list: `VALIDATION_FAILED`, `PRICE_CHANGED`, `STOCK_INSUFFICIENT`, `CONFLICT`, `PAYMENT_DECLINED`, `SHIPPING_UNAVAILABLE`, `NOT_FOUND`, `UNAUTHORIZED`, `FORBIDDEN`, `RATE_LIMITED`, `SERVICE_UNAVAILABLE`, `INTERNAL`. A database that refuses the connection becomes `SERVICE_UNAVAILABLE` with a `503`, not a `500`: browsing keeps working from static pages and the client can tell a broken shop from a broken request. The frontend translates the code and never reads the message text. No stack trace or SQL text ever reaches a client.

## API surface

Every route below is served under the global `api` prefix, so `GET /catalog/availability` is `GET /api/catalog/availability` on the wire.

| Route | Purpose | Caller |
|---|---|---|
| `GET /catalog/availability?skus=` | live stock and price per артикул | product page, cart, checkout |
| `GET /cart` | the stored cart priced from live catalog rows | cart page, header count |
| `POST /cart/items` | add one `sku`, or raise the quantity of a line already there | product page |
| `PATCH /cart/items/:sku` | set one line's quantity | cart page |
| `DELETE /cart/items/:sku` | drop one line | cart page |
| `DELETE /cart` | empty the cart | order placement |
| `POST /shipping/quotes` | carrier options by country and weight | checkout |
| `POST /orders` | repriced order plus stock reservation, one transaction. Answers `200` and the first order when an `idempotencyKey` repeats | checkout confirm |
| `GET /orders/by-token/:token` | one order by its confirmation token, never by its number | confirmation page |
| `POST /orders/one-click` | phone-only order. Planned, not built | product page |
| `GET /orders/track` | guest lookup by number and phone. Planned, not built | `/order/track` |
| `POST /quotes/custom` | custom and corporate requests | `/custom-order` |
| `POST /orders/by-token/:token/payment` | choose a method on a pending order. Extends the hold up to one hour after placement, expires an open Stripe session when the method changes, and answers a LiqPay handoff or a Stripe Checkout `url` | order page |
| `POST /webhooks/liqpay` | payment truth, signature checked | LiqPay |
| `POST /webhooks/stripe` | payment truth, raw body and `stripe-signature` verified; `checkout.session.completed` pays. Crypto is planned | Stripe |
| `GET /admin/payments/exceptions` | verified payments that could not pay their order, for an operator | `/admin/payments` |
| `GET /content/products`, `GET /content/products/:slug` | published documents for SSG | Next.js build and ISR |
| `GET /content/facet-landings`, `GET /content/redirects` | static path and redirect lists. Planned, not built | `generateStaticParams`, `next.config.ts` |
| `GET /content/preview/products/:id` | one draft revision, signed token | Next.js draft mode |
| `POST /admin/content/products`, `PATCH /:id`, `POST /:id/publish` | editor writes and publish | `/admin` |
| `POST /admin/media/upload-url`, `POST /admin/media/register` | presigned R2 `PUT` plus asset row, then registration once the object is in the bucket | `/admin` media library |
| `GET /admin/media`, `PATCH /admin/media/:id`, `DELETE /admin/media/:id` | asset grid with a reference count, per-locale alt text, and a delete that answers `409` while anything still points at the asset | `/admin` media library |
| `POST /admin/content/products/:id/revisions/:revisionId/restore` | replays a snapshot through the aggregate | `/admin` revision list |
| `GET /admin/content/products`, `GET /:id`, `GET /:id/revisions` | editor list with status filter and search, one document, its revisions | `/admin` |
| `POST /admin/content/products/:id/preview-token` | short-lived token bound to one product | `/admin` preview button |
| `GET /admin/orders`, `PATCH /admin/orders/:id/status` | operations | `/admin` |
| `GET /health` | readiness for Compose and uptime checks | infrastructure |

Every cart route answers with the whole `CartView`, so a caller never assembles one from parts. Each one requires an `x-cart-session` header and answers `400` without it: the API holds no cookie for the cart, because the session is minted and kept by the web app, see [[frontend-architecture]]. When Redis is unreachable the cart answers `SERVICE_UNAVAILABLE` with a `503`, so a cart outage never takes the catalog down with it.

## Tests

The test comes first. Domain tests need no database: aggregate transitions, `Money` maths, `OrderNumber` format, carrier choice rules. Adapter tests use mocked HTTP for each provider and carrier. E2e tests run against real Postgres and Redis, which CI already starts, and cover two buyers taking the last item, a repeated webhook, outbox delivery after a crash, guest order lookup, and publish creating the missing `stockItem` rows. Content tests also check that a draft never appears in a storefront query and that Lexical JSON fails Zod validation on an unknown node. Money is integer kopiyky everywhere. No floats.

## Trade-offs

- Aggregates plus mappers mean more files in `orders` and `inventory`. We accept it there and refuse it elsewhere, so the extra code sits where the money is.
- The outbox adds a table and a worker. Without it, a crash between commit and email loses the email silently.
- No command bus means handlers are injected by name. If handler count grows past roughly 50, revisit `@nestjs/cqrs`.
- Contexts share one database. Boundaries are social plus lint rules, not physical. A careless join across contexts is possible, so schema per context and code review are the guard.
- Content sits next to money in one process. A heavy editor query can touch checkout latency. Storefront content reads happen at build time, `/admin` is a handful of users, and both are read-mostly, so we accept it and watch the slow query log.
- TypeORM migrations are reviewed like code. `synchronize` stays off everywhere, local included.

## Related

[[system-design]] · [[catalog-data-model]] · [[deployment-platform]] · [[infrastructure]]
