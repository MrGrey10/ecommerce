# Cart — Design Spec

**Date:** 2026-08-22
**Project:** Art Mento
**Scope:** `cart` bounded context in the API, Redis storage keyed by a guest session, a `catalog` facade for pricing, Next proxy routes, cart drawer and `/cart` page, and the product page's add-to-cart button.

---

## 1. Decision

The cart lives in Redis behind the API, in a `cart` supporting context. The browser never talks to the API directly: Next proxies every cart call, owns the session cookie, and keeps the API host private. Every endpoint answers a fully priced cart, computed server-side in integer kopiyky.

Why the API rather than Next: order placement will need cart state server-side in one transaction with stock reservation, and money belongs in one place. Why Redis rather than Postgres: a cart is not a financial record, the TTL comes free, and `docs/backend-architecture.md` already picks Redis for carts and sessions.

This is the first slice of the checkout epic. It ends where reservations begin.

```
apps/web (Next.js 16)                        apps/api (NestJS 11)
  cart drawer, /cart page ─┐
  product add-to-cart ─────┤
                           ▼
  /api/cart            ────────────▶ GET    /cart          (x-cart-session)
  /api/cart/items      ────────────▶ POST   /cart/items
  /api/cart/items/:sku ────────────▶ PATCH  /cart/items/:sku
                                     DELETE /cart/items/:sku
                                     DELETE /cart
                                              │
                                     catalog.publicApi.pricedLines(skus)
                                              │            │
                                     content.publicApi   inventory.publicApi
                                              │
                                     Redis: cart:{sessionId}, TTL 7 days
```

---

## 2. What the cart holds

Redis stores one key per session, `cart:{sessionId}`, holding only what the buyer chose:

```ts
{
  lines: [{ sku: string, quantity: number, addedPriceUah: number, addedAt: string }],
  updatedAt: string
}
```

`addedPriceUah` is evidence, never a promise. Every read reprices from the catalog and charges the current price; the stored value exists so a line can be flagged as changed.

This shape is internal. It is not exported as a contract, and nothing outside the context reads it.

Caps, enforced at the edge: quantity 1–10 per line, at most 20 distinct lines per cart. Both are `VALIDATION_FAILED`.

---

## 3. What an endpoint returns

Every cart endpoint answers the same `CartView`, so a client never merges a partial response into its own state.

```ts
interface CartLineView {
  sku: string;
  slug: string;
  name: LocalizedString;
  image: { key: string; lqip?: string | null; alt: LocalizedString } | null;
  metalColor: 'white' | 'yellow' | 'red';
  size?: string | null;
  quantity: number;
  unitPriceUah: number;          // current catalog price, integer kopiyky
  lineTotalUah: number;          // unitPriceUah × quantity
  addedPriceUah: number;         // what it cost when it went in
  priceChanged: boolean;
  availability: 'in-stock' | 'made-to-order' | 'insufficient' | 'unavailable';
  available: number;             // 0 for made-to-order and unavailable
}

interface CartView {
  lines: CartLineView[];
  itemCount: number;
  subtotalUah: number;
  currency: 'UAH';
  issues: { sku: string; kind: 'price-changed' | 'insufficient-stock' | 'unavailable' }[];
  checkoutReady: boolean;        // false while any blocking issue stands
  updatedAt: string;
}
```

A line carries what a drawer needs to render without a second fetch. `priceChanged` alone does not block checkout; `insufficient-stock` and `unavailable` do.

Only `sku` and `quantity` go in. Engraving and gift wrap arrive with their own features, each with the validation they need; storing a shape nothing can produce would be speculation.

---

## 4. Rules

- **Prices are live.** A read reprices every line from `content` and charges the current price. A stale price is never charged, and never quoted.
- **Nothing is edited behind the buyer's back.** A line whose stock ran out keeps its quantity and gains a flag. The drawer shows the problem; checkout refuses while it stands. The shop does not silently reduce a basket.
- **The cart holds no stock.** Reservations happen inside the order transaction, which is the next slice. Until then a cart is a statement of intent.
- **Money is integer kopiyky, computed server-side.** The client renders totals it was given. Display currency conversion is out of scope here.
- **A draft is not buyable.** An unpublished or unknown sku is `404`, checked through the catalog facade, so `/admin` work in progress cannot enter a cart.
- **The session is opaque.** A uuid in an httpOnly, same-site `artmento_cart` cookie, minted by the Next proxy on the first write, forwarded to the API as `x-cart-session`. The API parses no cookies. A `GET` with no cookie answers an empty cart and mints nothing, so a crawler cannot create sessions.
- **Adding a sku already in the cart raises its quantity**, up to the cap, rather than making a second line. `addedPriceUah` stays as it was on the first add, because that is when the buyer saw the price.
- **A quantity of zero is not a way to delete.** `PATCH` takes 1–10; removing a line is `DELETE`. One way to do a thing.
- **`itemCount` is the sum of quantities**, not the number of lines, because it is what the header badge shows.
- **Seven days.** Redis TTL, refreshed on every write, matching the cart lifetime in `docs/system-design.md`.

---

## 5. Contexts and files

**New — `apps/api/src/contexts/cart/`** (supporting context, so flat: no `domain/` layer)

- `cart.service.ts` — the rules above
- `cart.pricing.ts` — pure functions: totals, flags, availability mapping
- `domain/ports/cart-store.port.ts` — `read`, `write`, `clear`
- `infrastructure/redis-cart.store.ts` — the port over Redis, TTL on write
- `api/cart.controller.ts` — the five routes, session from a header
- `cart.module.ts`, `public-api.ts`

**New — `apps/api/src/contexts/catalog/public-api.ts`**

`pricedLines(skus)` returns current price, availability and the card image per sku, joining `content.publicApi` and `inventory.publicApi`. The catalog context has a controller today and no facade; the cart is the second consumer, so it gets one.

**New — `packages/shared-types/src/cart/`** — `cartLineInputSchema`, `CartView`, `CartLineView`, issue kinds.

**New — `apps/web/src/`**

- `app/api/cart/route.ts` (GET, DELETE), `app/api/cart/items/route.ts` (POST), `app/api/cart/items/[sku]/route.ts` (PATCH, DELETE) — proxy, cookie, error mapping
- `shared/api/cart.ts` — server-only client
- `features/cart/model/store.ts` — Zustand mirror of `CartView`
- `features/cart/ui/{cart-drawer,cart-line,cart-count}.tsx`
- `app/[locale]/(checkout)/cart/page.tsx` — the `/cart` page from the site map, reusing `cart-line`

**Modified** — the product page's add-to-cart button, which is a disabled stub today; `messages/{uk,en}.json`.

---

## 6. Errors

| Case | Status | Code |
|---|---|---|
| quantity out of range, too many lines, malformed body | 400 | `VALIDATION_FAILED` |
| sku unknown, or belongs to a draft | 404 | `NOT_FOUND` |
| quantity 0 on `PATCH` | 400 | `VALIDATION_FAILED` |
| Redis unreachable | 503 | `SERVICE_UNAVAILABLE` |

There is no `PRICE_CHANGED` error here. A changed price is a flag on a line, not a failure — the error belongs to order placement, where the buyer commits.

Redis down means the drawer says the cart is unavailable and the storefront keeps browsing, which is the behaviour `docs/system-design.md` already promises.

---

## 7. Testing

Test first, per the working agreement.

**Pure, no infrastructure:** totals over several lines and quantities; `priceChanged` when the catalog price moved; availability mapping for in-stock, low stock below quantity, zero stock, made-to-order, and a sku the catalog no longer publishes; `checkoutReady` false while a blocking issue stands and true when only a price changed.

**E2e against the real Redis and Postgres:** add, patch, delete, clear; a second add of the same sku raising quantity rather than duplicating a line, keeping the first `addedPriceUah`; a `GET` with an unknown session answering an empty cart without writing a key; TTL refreshed on write; unknown sku 404; a draft product's sku 404; quantity and line caps; a price edited under a live cart surfacing as `priceChanged` with the new price charged; stock set to zero surfacing as `insufficient` without touching quantity; a flushed Redis reading as an empty cart rather than an error.

**Web:** route handlers mint the cookie once and reuse it, forward the session, and map a 503 to a cart-unavailable state; the store reconciles an optimistic add against the server's answer; the drawer renders both flags and refuses checkout while a line is blocked.

**By hand:** add from a product page, see the count, reload and still have the cart, change the price in `/admin` and watch the drawer flag it.

---

## 8. Out of scope

Reservations, order placement, one-click buy, shipping quotes, payments, engraving and gift wrap lines, currency conversion in the cart, and merging a guest cart into an account — there is no `users` context yet. Each is its own slice.

---

## 9. Related

[[system-design]] · [[backend-architecture]] · [[frontend-architecture]] · [[catalog-data-model]] · [[site-map]]
