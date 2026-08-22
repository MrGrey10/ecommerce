# Frontend Architecture

> **Decision:** Next.js 16 App Router. Server Components by default. Feature folders in `src/features/*`. Zustand only for the cart. next-intl for `uk` and `en`.

## Context

The shop is content-heavy and SEO matters. Category and product pages must be prebuilt and crawlable. At the same time, cart, checkout and the engraving preview need real interaction. The web app also carries the editor: our CMS has no hosted studio, so `/admin` is ours to build. Our folder rules must keep storefront, editor and commerce apart without extra ceremony.

## Decision

| Area | Pick |
|---|---|
| Framework | Next.js 16 App Router, React 19 |
| Default component | Server Component. `'use client'` only where interaction needs it |
| Folders | **light modular**: `src/features/<name>/{ui,api,model}` plus `src/shared` |
| Styling | Tailwind v4 with shadcn/ui, see [[design-system]] |
| Client state | Zustand, one store: the cart. Nothing else |
| Server data | `fetch` inside Server Components with Next cache tags. No client data library in v1 |
| i18n | next-intl. Locale in the path. Messages in `/messages/{uk,en}.json` |
| Forms | React Hook Form with Zod. Schemas shared with the API contract |
| Analytics | GA4 and Meta Pixel through one loader behind cookie consent |

We looked at Feature-Sliced Design and rejected it. Strict layer rules cost more than they give at this size. Plain Next.js colocation was also rejected. Checkout and catalog would share one big `components/` folder within a month.

## Structure

```
apps/web/src/
  app/
    [locale]/
      (storefront)/       home, shop, collections, promo, guides, journal, help, legal
      (checkout)/         cart, checkout, order/success, order/track. Own small layout
      (account)/          orders, addresses, wishlist
    admin/                editor and operations. Dynamic, admin role only
    api/revalidate/       publish hook from the API outbox worker
    api/preview/          draft mode enter and exit
    api/availability/     server-side proxy for live stock, so the API host stays private
    api/cart/             server-side proxy for the cart, owner of the session cookie
    api/admin/sign-in/    password sign-in that sets the editor session cookie
  features/
    catalog/              product grid, filter rail, sort, pagination
    product/              gallery, variant picker, spec block, availability, add to cart
    engraving/            live preview canvas, text and font input, validation
    cart/                 store, drawer, line items, header count, add to cart
    checkout/             steps, shipping quotes, payment method
    one-click/            phone-only order modal
    order-tracking/       guest lookup by order number and phone
    account/  guides/  journal/  boutiques/  custom-order/
    admin/                product form with uk|en tabs, variant grid, Lexical editor,
                          media library and picker, sign-in form
    admin-orders/         order list, status change, stats
  shared/
    api/                  typed clients: content (REST, server-only) and commerce (REST)
    admin/                editor session cookie, per-request API token, preview links
    ui/                   shadcn primitives and our wrappers
    lib/                  money, locale, seo, jsonld, analytics
    config/               filters, routes, feature flags
    richtext/             React serializer. The Lexical node schema lives in `packages/shared-types`
```

Each feature has `ui/` for components, `api/` for its data calls, `model/` for types, state and pure logic. A feature may import from `shared`, never from another feature. Review is the guard today; the ESLint `no-restricted-imports` rule meant to enforce it is not wired yet. If two features need the same thing, we move it to `shared`. The `app/` folder only composes features and owns routing, metadata and cache settings.

`/admin` is one more consumer of the same rules: `admin` and later `admin-orders` are ordinary features. They are client-heavy and outside the performance budget below, so their bundle never reaches a storefront route.

## Server and client split

Server Components render content and everything Google needs: grids, spec blocks, guides, JSON-LD, metadata. Client Components are only these: variant picker, engraving preview, cart drawer, checkout steps, filter rail interaction, search input. Simple test: if turning off JavaScript would break the meaning of the page, it must stay on the server.

This affects the product page. We build it statically with content and price. Then one small client component asks for live stock on load: `GET /catalog/availability?skus=…`. The other option is an "in stock" badge that can be one hour old, which is worse.

## Data fetching

- **Content.** `shared/api/content` runs in Server Components only, never in the browser. Requests are tagged (`catalog`, `product:{slug}`) so a publish can invalidate them precisely.
- **Commerce API.** REST through `shared/api/commerce`. Reads that can run on the server do, for example shipping quotes. Writes run from client components: add to cart goes through our own `/api/cart*` routes rather than straight to the API, and place order will do the same.
- **Revalidation.** After a publish, the API outbox worker calls `/api/revalidate` with a bearer secret, then we call `revalidateTag('product:{slug}')` and `revalidateTag('catalog')`. Tags are better than path lists. One product change should not force us to guess which filter pages contain it. The worker retries, and the route is safe to call twice. Next 16 wants a cache-life profile with every tag, and we purge with `max`.
- **Preview.** `/api/preview` checks a token signed with `PREVIEW_SECRET` and bound to one product id, enables draft mode, and remembers which draft to render in an httpOnly cookie. Content requests then read the draft revision. Draft pages are `no-store` and carry `robots: noindex`. `/api/preview/exit` clears both.
- **Live stock.** The variant picker is the only client component that talks to the API, and it does so through `/api/availability`, so the API host and its tokens never reach the browser. If the API is down that route answers an empty list and the page still renders.
- **Cart.** The real cart lives in Redis behind the API, and Zustand mirrors it. Every mutation goes through `/api/cart*` — add, set quantity, remove — and the store replaces its whole view with the `CartView` the server answers. Adding bumps the header count on the spot and rolls that back if the write fails, and it is the only thing the store ever guesses at. Those route handlers own the `artmento_cart` cookie: httpOnly, `SameSite=Lax`, seven days, an opaque id minted on the first write and forwarded to the API as `x-cart-session`. Neither the session nor the API host ever reaches the browser. The store never computes a total. `itemCount`, every line total, `subtotalUah` and `checkoutReady` all come from the server, so the header count and the cart page cannot disagree with what checkout will charge. A `503` from the proxy puts the store into an unavailable state that says so and keeps the rest of the page working.

## i18n

Every storefront route has a locale prefix: `/uk/…` or `/en/…`. `/` redirects by cookie, then `Accept-Language`, then `uk`. Route slugs are English and the same for both locales, see [[site-map]]. UI text lives in `/messages/*.json`. Product text comes from content `{uk,en}` fields. Emails use `Order.locale`. `/admin` is English only, even though it edits both locales side by side. Access is a password sign-in that sets an httpOnly, same-site session cookie; the API token is minted per request, carries `aud: api` and lives for a minute, so the browser never holds a long-lived admin credential and the cookie is useless as a bearer. Sign-in allows five wrong passwords per caller in fifteen minutes, then answers `429` with a `Retry-After`, and fifty across all callers in the same window, so rotating a forged `X-Forwarded-For` buys nothing. The caller is the last hop in that header, the one Caddy appends, never the leftmost value a client can write. The table of callers is capped, because its keys come from a header. That counter lives in the Next process, which is one container today; a second replica, or a wish to survive a restart, would need it in Redis. This is deliberately a small stand-in for NextAuth. API error codes map to local messages in `shared/lib/errors.ts`. We never show a raw server message.

## Performance budget

Category and product pages: LCP under 2.5 s on 4G, CLS under 0.1, first JS under 180 kB gzipped.

How we hold it: `next/image` over R2 originals from `cdn.artmento.com`, with explicit sizes everywhere, because photos are most of the payload. Each image ships its stored `lqip` blur as the placeholder. `next/font` self-hosted with `display: swap`. No client data library. The filter rail hydrates on first interaction. Gallery zoom and 360° video load late. Photos ship as AVIF or WebP in 2–3 sizes. Only the first card image uses `priority`.

## Accessibility

Radix primitives inside shadcn give keyboard and focus behaviour for free. We keep it by never removing focus rings. Size and variant pickers are real radio groups, not clickable divs. The engraving preview also announces the entered text for screen readers. Color pairs are checked against WCAG AA at token level, see [[design-system]].

## Feature flags

Flags come from env at build time and are read through `shared/config/flags.ts`. We never check env inline in a component.

| Flag | Default | Controls |
|---|---|---|
| `NEXT_PUBLIC_HAS_BOUTIQUE` | `false` | `/boutiques`, `/appointment`, pickup option, `LocalBusiness` JSON-LD |
| `NEXT_PUBLIC_ONE_CLICK` | `true` | one-click buy button on the product page |
| `NEXT_PUBLIC_ENGRAVING` | `true` | engraving editor and its entry point |
| `NEXT_PUBLIC_GIFT_CARDS` | `true` | `/gifts/gift-card` and the gift wrap step |
| `NEXT_PUBLIC_REVIEWS` | `false` | Phase 2 review block |
| `NEXT_PUBLIC_INSTALLMENTS` | `false` | Phase 2 installment hint and payment method |

A flag only hides UI. The API still validates every request, so a flag can never allow something the backend rejects.

## Tests

Vitest and React Testing Library cover feature logic: variant selection, engraving validation, money format, cart sync. Playwright covers flows that cost money when broken: browse, filter, product page, add to cart, checkout with a payment stub, one-click buy, guest order tracking, locale switch. Tests come before the component.

## Trade-offs

- `shared` will collect junk unless we require a second real use before moving code there. That is the review rule.
- No client query library means manual loading and error states in checkout. Fine for a few writes. We revisit if the account area grows.
- Static product pages plus live stock means two sources on one page. The join key is `sku`. If the availability call fails, we show "check availability", never "in stock".

## Related

[[design-system]] · [[site-map]] · [[system-design]] · [[catalog-data-model]]
