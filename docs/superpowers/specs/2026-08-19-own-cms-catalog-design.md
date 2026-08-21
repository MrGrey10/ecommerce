# Own CMS & Product Catalog — Design Spec

**Date:** 2026-08-19
**Project:** Art Mento
**Replaces:** `2026-04-16-cms-catalog-design.md` (Sanity-based, dropped)
**Scope:** `content` bounded context in the API, `/admin` editor UI, Cloudflare R2 media, Lexical rich text, SSG catalog list + product detail, publish → revalidate, draft preview, seed data.

---

## 1. Decision

No hosted CMS. Content lives in the same PostgreSQL as money, in a `content` schema owned by a `content` bounded context in `apps/api`. The editor is ours: `/admin` in `apps/web`. Photos go to Cloudflare R2 and are served from `cdn.artmento.com`. Rich text is Lexical JSON validated by Zod.

Why: a hosted CMS adds a second data plane, a publish webhook we can lose, a nightly drift check, and a per-seat bill. See [[catalog-data-model]] and [[system-design]].

```
apps/web (Next.js 16)                    apps/api (NestJS 11)
  /[locale]/shop  ─ SSG+ISR ──────▶ GET  /content/products
  /[locale]/product/[slug]/[sku] ─▶ GET  /content/products/:slug
                                   GET  /catalog/availability?skus=  (live stock)
  /admin/products  ───────────────▶ POST /admin/content/products
                                   PATCH /admin/content/products/:id
                                   POST /admin/content/products/:id/publish
  /admin/media     ───────────────▶ POST /admin/media/upload-url  → presigned R2 PUT
  /api/revalidate  ◀───────────────  outbox worker after content.published
  /api/preview     ───────────────▶ GET  /content/preview/products/:id (signed token)
                                          │
                                   PostgreSQL: content.* · inventory.* · orders.*
                                   Cloudflare R2: media originals
```

---

## 2. Data model (v1 slice)

Tables in schema `content`, TypeORM migrations, `synchronize` off. Full field list in [[catalog-data-model]]; this slice ships:

| Table | Columns (short) |
|---|---|
| `product` | `id`, `slug` (unique), `status`, `name` jsonb, `description` jsonb (Lexical), `type`, `metal`, `fineness`, `metalColors`, `averageWeightGrams`, `shippingWeightGrams`, `dimensionsMm`, `tags`, `seo` jsonb, `collectionId`, `madeToOrderDays`, `engraving` jsonb, `publishedAt`, `createdAt`, `updatedAt` |
| `product_variant` | `id`, `productId`, `sku` (unique), `metalColor`, `size`, `caratTotal`, `priceUah` int, `compareAtPriceUah`, `weightGrams`, `order` |
| `product_stone` | `id`, `productId`, `kind`, `color`, `caratTotal`, `count`, `origin`, `certificate` jsonb |
| `product_image` | `id`, `productId`, `assetId`, `alt` jsonb, `focal` jsonb, `order` |
| `product_revision` | `id`, `productId`, `snapshot` jsonb, `authorId`, `createdAt` |
| `media_asset` | `id`, `key`, `mime`, `width`, `height`, `bytes`, `lqip`, `checksum`, `createdAt` |
| `collection` | `id`, `slug`, `name` jsonb, `story` jsonb, `heroAssetId`, `order`, `status` |

Out of this slice, kept in the model doc for later: `facetLanding`, `guide`, `boutique`, `redirect`, `video`.

Money is integer kopiyky. Localized fields are `{ uk, en }` jsonb. Every write validates through Zod (`LocalizedString`, `LexicalDoc`, `Sku`, `Fineness`).

---

## 3. Content context shape

```
apps/api/src/contexts/content/
  public-api.ts                    getPublishedProduct, listPublished, getVariant(sku)
  content.module.ts  content.di.ts
  domain/
    entities/product.aggregate.ts  draft(), update(), publish(), archive()
    value-objects/sku.vo.ts  localized-string.vo.ts  lexical-doc.vo.ts
    events/content-published.event.ts
    ports/media-storage.port.ts    presignUpload(), delete()
    repositories/product.repository.ts
    errors/slug-taken.error.ts  invalid-lexical.error.ts  duplicate-sku.error.ts
  application/
    commands/save-draft.handler.ts  publish-product.handler.ts  register-asset.handler.ts
    queries/list-published.query.ts  get-by-slug.query.ts  get-draft.query.ts   (plain SQL)
  infrastructure/
    db/*.entity.ts  product.repository.ts  mappers/product.mapper.ts
    adapters/r2/r2-media-storage.adapter.ts
  api/content.controller.ts  admin-content.controller.ts  admin-media.controller.ts  dto/
```

`catalog` context keeps the storefront read model: `checkPrices(lines)` and `GET /catalog/availability` join content variants with `inventory.stockItem` through both facades — never a cross-schema SQL join.

**Publish is one transaction:** validate → insert `product_revision` → set `status: published`, `publishedAt` → upsert missing `inventory.stockItem` rows (`stockCount: 0`) → `outbox.add(content.published { slug, skus })`. After commit the outbox worker `POST`s `/api/revalidate`. Both are safe to run twice.

---

## 4. Editor UI (`/admin`)

Outside `[locale]`, English only, dynamic, `noindex`. Guarded by a password sign-in that sets an httpOnly, same-site session cookie; each API call carries a freshly minted one-minute admin token. NextAuth replaces the sign-in later without touching the rest.

| Route | Contents |
|---|---|
| `/admin/products` | table: name, sku count, status, price range, updated. Search, status filter |
| `/admin/products/new`, `/admin/products/[id]` | editor form |
| `/admin/media` | asset grid, upload, alt text, focal point |
| `/admin/orders` | existing operations view, unchanged by this spec |

Editor form sections: **Content** (uk/en tabs: name, description via Lexical, SEO), **Specs** (type, metal, проба, coating, assay mark, weight, dimensions, stones repeater), **Variants** (pick metal colors × sizes → generated grid; per row sku, price, weight; sku auto-suggested, editable), **Media** (drag-order images, alt per locale, focal point), **Engraving** (toggle plus limits), **Publish bar** (Save draft · Preview · Publish, plus revision list with restore).

Rules: autosave draft on blur (debounced `PATCH`), never autosave a published document — publishing is an explicit click. Zod schema shared with the API through `packages/shared-types`, so the form and the endpoint reject the same input.

---

## 5. Storefront rendering

| Page | Method | Data |
|---|---|---|
| `/[locale]/shop` | SSG, `revalidate = 3600`, tag `catalog` | `GET /content/products` |
| `/[locale]/product/[slug]/[sku]` | SSG, `revalidate = 3600`, tags `catalog` + `product:{slug}` | `GET /content/products/:slug`; stock fetched client-side |
| `/[locale]/collections/[slug]` | SSG, tag `catalog` | published collection plus its products |

`generateStaticParams` lists locales × published slugs (× variant skus for the product route). Missing slug → `notFound()`. Draft documents never appear in these queries. Images use `next/image` with the stored `lqip` as `blurDataURL`; `remotePatterns` allows `cdn.artmento.com` only.

**Revalidate route** (`POST /api/revalidate`): `Authorization: Bearer $REVALIDATE_SECRET`, compared with `timingSafeEqual`, else `401`. Body `{ slug, skus }` → `revalidateTag('catalog', 'max')`, `revalidateTag('product:'+slug, 'max')`, returns `{ revalidated: true }`. Next 16 requires the cache-life profile as a second argument.

**Preview route** (`GET /api/preview?token=…&id=…`): verifies an HMAC token signed with `PREVIEW_SECRET` (10-minute expiry), enables draft mode, redirects to the product page. Draft responses are `no-store` plus `X-Robots-Tag: noindex`. `/api/preview/exit` clears it.

---

## 6. Media pipeline

1. `/admin` asks `POST /admin/media/upload-url` with `mime`, `bytes`, `checksum`. API rejects anything not `image/(jpeg|png|webp|avif)` or over 15 MB, and returns a presigned R2 `PUT` valid for 5 minutes plus a draft `media_asset` row.
2. Browser `PUT`s the file straight to R2. No bytes through the API.
3. Browser reports back dimensions and a client-computed `lqip`; the API verifies the object exists (`HEAD`), stores metadata, marks the asset ready.
4. Storefront requests `cdn.artmento.com/{key}` through `next/image`, which resizes with sharp and caches on disk. Cloudflare caches the output.
5. Deleting an asset that a document references is rejected. R2 bucket versioning is on with a 30-day delete window.

---

## 7. Environment variables

Replaces the two hosted-CMS vars. Added to `.env.example`:

```bash
# Auth
NEXTAUTH_SECRET=              # signs the editor session and the admin api token
ADMIN_PASSWORD=               # editor sign-in, stand-in until NextAuth lands

# Content editor / ISR
REVALIDATE_SECRET=            # api ↔ web shared bearer, openssl rand -hex 32
PREVIEW_SECRET=               # HMAC key for draft preview tokens

# Media (Cloudflare R2)
R2_ACCOUNT_ID=
R2_BUCKET_MEDIA=artmento-media
R2_MEDIA_ACCESS_KEY_ID=
R2_MEDIA_SECRET_ACCESS_KEY=
NEXT_PUBLIC_CDN_BASE_URL=https://cdn.artmento.com
```

No `NEXT_PUBLIC_*` secret. `REVALIDATE_SECRET` and `PREVIEW_SECRET` are server-only in both apps.

---

## 8. Dependencies

**api:** `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` (R2 is S3-compatible), `zod` (already), `sharp` only if we validate dimensions server-side.
**web:** `lexical` + `@lexical/react` + `@lexical/headless` (editor and serializer), `@tanstack/react-table` for the admin tables, existing shadcn/ui and Zustand.

No new container, no new SaaS account.

---

## 9. Seed data

`pnpm --filter @art-mento/api seed:content` inserts 6 published products across both metals (gold 585/750, silver 925), 3–12 variants each, one collection, and demo `media_asset` rows pointing at a shared `artmento-media-dev` R2 prefix. Idempotent by slug, so it can run repeatedly. This replaces hand-entering demo content in a hosted studio.

---

## 10. Tests

TDD, test first, per [[backend-architecture]]:

- **Domain:** `Product.publish()` refuses an empty variant list, a duplicate sku, invalid Lexical, a taken slug; revision snapshot is written on every save.
- **Application:** publish creates missing `stockItem` rows and exactly one outbox row; publish twice is idempotent.
- **API e2e** (real Postgres): draft is invisible to `GET /content/products`; visible through preview with a valid token, `401` without; `POST /admin/*` needs `role: admin`; upload-url rejects a bad mime.
- **Web:** revalidate route returns `401` without the bearer and calls both tags with it; Lexical serializer renders headings, lists, links and rejects unknown nodes; product page renders localized name and disables sold-out variants.

---

## 11. Out of scope

Filters and facet landing pages · search · guides, journal, boutiques, redirects tables · 360° video · engraving live preview · scheduled publishing · multi-user editing locks · image crop beyond focal point · cart and checkout (already specced elsewhere).
