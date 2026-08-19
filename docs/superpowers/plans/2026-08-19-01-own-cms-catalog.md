# Own CMS & Product Catalog — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development or superpowers:executing-plans to work task-by-task. Every task is test-first (superpowers:test-driven-development). Steps use `- [ ]` for tracking.

**Spec:** `docs/superpowers/specs/2026-08-19-own-cms-catalog-design.md`
**Replaces:** `2026-04-16-01-cms-catalog.md` (Sanity-based, dropped)

**Goal:** a working content pipeline we own — `content` context in the API, `/admin` editor, R2 media, Lexical rich text, SSG shop and product pages, publish → revalidate, draft preview, seeded demo catalog.

**Order of work:** contracts → database → domain → application → HTTP → seed → storefront → editor → preview. Nothing depends on a hosted service, so every task is verifiable locally with `docker compose up -d`.

---

## File Map

**Create — `packages/shared-types`:**
- `src/content/localized-string.ts` — `LocalizedString` Zod schema and type
- `src/content/lexical.ts` — `LexicalDoc` node schema (allow-list) and type
- `src/content/product.ts` — `ProductDraftInput`, `VariantInput`, `PublishedProduct`, `ProductListItem` DTOs
- `src/content/media.ts` — `UploadUrlRequest`, `UploadUrlResponse`, `MediaAsset`

**Create — `apps/api/src/contexts/content/`:** as laid out in spec §3
- `domain/entities/product.aggregate.ts`, `domain/value-objects/{sku,localized-string,lexical-doc}.vo.ts`
- `domain/events/content-published.event.ts`, `domain/ports/media-storage.port.ts`
- `domain/repositories/product.repository.ts`, `domain/errors/*.ts`
- `application/commands/{save-draft,publish-product,register-asset}.handler.ts`
- `application/queries/{list-published,get-by-slug,get-draft}.query.ts`
- `infrastructure/db/{product,product-variant,product-stone,product-image,product-revision,media-asset,collection}.entity.ts`
- `infrastructure/db/product.repository.ts`, `infrastructure/db/mappers/product.mapper.ts`
- `infrastructure/adapters/r2/r2-media-storage.adapter.ts`
- `api/{content,admin-content,admin-media}.controller.ts`, `api/dto/*`
- `content.module.ts`, `content.di.ts`, `public-api.ts`

**Create — `apps/api/src/`:**
- `contexts/inventory/` — minimal: `stock-item.entity.ts`, `public-api.ts` with `ensureStockItems(skus)`, `getAvailability(skus)`
- `contexts/catalog/` — `catalog.controller.ts` with `GET /catalog/availability`, joins content + inventory facades
- `system/outbox/` — `outbox.entity.ts`, `outbox.service.ts`, `outbox-publisher.worker.ts`
- `system/config/api-env.schema.ts` — Zod env schema, parsed at boot
- `migrations/*` — TypeORM migrations, one per task that touches tables
- `scripts/seed-content.ts` — idempotent demo catalog

**Create — `apps/web/src/`:**
- `shared/api/content.ts` — server-only typed content client with `next` tags
- `shared/richtext/{schema.ts,serializer.tsx}` — Lexical → React
- `app/api/revalidate/route.ts`, `app/api/preview/route.ts`, `app/api/preview/exit/route.ts`
- `app/[locale]/(storefront)/shop/page.tsx`
- `app/[locale]/(storefront)/product/[slug]/[sku]/page.tsx`
- `app/admin/layout.tsx`, `app/admin/products/page.tsx`, `app/admin/products/[id]/page.tsx`, `app/admin/media/page.tsx`
- `features/content-editor/**`, `features/media-library/**`

**Modify:**
- `.env.example`, `.env` — 7 new vars (spec §7)
- `apps/api/package.json` — `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `zod`, `@nestjs/event-emitter`, `@nestjs/schedule`, migration and seed scripts
- `apps/web/package.json` — `lexical`, `@lexical/react`, `@lexical/headless`, `@tanstack/react-table`, `zod`
- `apps/web/next.config.ts` — `images.remotePatterns` for `NEXT_PUBLIC_CDN_BASE_URL`
- `apps/web/messages/{uk,en}.json` — `shop`, `product`, `spec` keys
- `packages/shared-types/src/index.ts` — export the content contracts
- `docker-compose.yml` — add MinIO for local S3-compatible media (R2 stand-in)

---

## Task 1: Env schema and secrets

- [ ] **Step 1 (test first):** `apps/api/src/system/config/api-env.schema.spec.ts` — parsing `{}` throws listing missing keys; a full fixture parses; `R2_BUCKET_MEDIA` defaults to `artmento-media`.
- [ ] **Step 2:** write `api-env.schema.ts` (Zod) covering `DATABASE_URL`, `REDIS_URL`, `PORT`, `WEB_URL`, `REVALIDATE_SECRET`, `PREVIEW_SECRET`, `R2_ACCOUNT_ID`, `R2_BUCKET_MEDIA`, `R2_MEDIA_ACCESS_KEY_ID`, `R2_MEDIA_SECRET_ACCESS_KEY`, `R2_ENDPOINT` (MinIO locally), and parse it in `main.ts` before `NestFactory`.
- [ ] **Step 3:** append the vars from spec §7 plus `R2_ENDPOINT=http://localhost:9000` to `.env.example`; generate real local values into `.env` with `openssl rand -hex 32` (twice). `.env` stays gitignored.
- [ ] **Step 4:** add MinIO to `docker-compose.yml` (`minio/minio`, ports `9000`/`9001`, volume, healthcheck, `MINIO_ROOT_USER=artmento`), plus a `createbuckets` one-shot that makes `artmento-media` public-read.
- [ ] **Step 5:** verify — `docker compose up -d`, then `pnpm --filter @art-mento/api test` green and `pnpm --filter @art-mento/api start` fails loudly when a var is removed from `.env`.
- [ ] **Step 6:** commit `feat: add Zod env schema and local S3 media service`.

---

## Task 2: Shared content contracts

- [ ] **Step 1 (test first):** `packages/shared-types/src/content/*.spec.ts` — `LocalizedString` rejects a missing `uk`; `LexicalDoc` accepts a paragraph/heading/list/link tree and rejects an unknown node type and a `javascript:` link; `ProductDraftInput` rejects a non-integer `priceUah`, a duplicate sku inside one payload, and an empty variant list on publish input.
- [ ] **Step 2:** implement the schemas and DTO types, export from `src/index.ts`.
- [ ] **Step 3:** verify `pnpm --filter @art-mento/shared-types test` and `pnpm -w type-check`.
- [ ] **Step 4:** commit `feat: add shared content contracts (localized, lexical, product DTOs)`.

---

## Task 3: Content schema and migrations

- [ ] **Step 1:** add TypeORM migration scripts to `apps/api/package.json` (`migration:generate`, `migration:run`, `migration:revert`) and a `data-source.ts` that reads the parsed env, `schema: 'content'` per entity, `synchronize: false`.
- [ ] **Step 2 (test first):** `apps/api/test/content-schema.e2e-spec.ts` — after `migration:run`, inserting two products with the same `slug` violates a unique index; two variants with the same `sku` violate a unique index; `priceUah` rejects a negative value (check constraint).
- [ ] **Step 3:** write the entities from spec §2 plus the `content` schema creation, generate the migration, run it.
- [ ] **Step 4:** verify `pnpm --filter @art-mento/api test:e2e` green against the Compose Postgres.
- [ ] **Step 5:** commit `feat: add content schema entities and initial migration`.

---

## Task 4: Product aggregate

- [ ] **Step 1 (test first):** `product.aggregate.spec.ts`, no database — `Product.draft()` starts `status: 'draft'`; `update()` on a published product keeps it published but records a revision; `publish()` throws `EmptyVariantListError` with no variants, `DuplicateSkuError` on repeated sku, `InvalidLexicalError` on a bad description; `publish()` raises exactly one `ContentPublished` event carrying `slug` and every `sku`; publishing twice with no change raises no second event.
- [ ] **Step 2:** implement the aggregate, value objects (`Sku`, `LocalizedString`, `LexicalDoc`, `Fineness`) and domain errors. No ORM imports in `domain/`.
- [ ] **Step 3:** verify unit tests green.
- [ ] **Step 4:** commit `feat: add content product aggregate with publish invariants`.

---

## Task 5: Repository, mapper, outbox

- [ ] **Step 1 (test first):** `product.repository.e2e-spec.ts` — save a draft aggregate, reload it, all fields and variant order round-trip; every save appends one `product_revision` row; `outbox.add()` inside the same transaction rolls back with the aggregate on failure.
- [ ] **Step 2:** implement `product.mapper.ts`, `product.repository.ts` (TypeORM), `system/outbox/` (entity, service, `@Transactional` helper).
- [ ] **Step 3:** verify e2e green.
- [ ] **Step 4:** commit `feat: add content repository, mapper and transactional outbox`.

---

## Task 6: Publish command and inventory hand-off

- [ ] **Step 1 (test first):** `publish-product.handler.e2e-spec.ts` — publishing creates one `inventory.stock_item` row per new sku with `stockCount: 0` and leaves an existing row's count untouched; one outbox row is written; the whole thing is one transaction (force a failure after stock creation → nothing persists); running publish twice creates no duplicate stock rows.
- [ ] **Step 2:** implement `inventory` context minimum (`stock_item` entity + migration + `public-api.ts` with `ensureStockItems`, `getAvailability`), then `save-draft.handler.ts` and `publish-product.handler.ts`.
- [ ] **Step 3:** verify e2e green.
- [ ] **Step 4:** commit `feat: publish content and create inventory stock items in one transaction`.

---

## Task 7: Media storage port and R2 adapter

- [ ] **Step 1 (test first):** `r2-media-storage.adapter.e2e-spec.ts` against MinIO — `presignUpload()` returns a URL that accepts a `PUT` of an allowed mime and that expires; `head()` reports an object that was uploaded; `register-asset.handler.spec.ts` rejects `image/svg+xml`, rejects over 15 MB, rejects registering an asset whose object is missing.
- [ ] **Step 2:** implement `media-storage.port.ts`, the R2/S3 adapter (`@aws-sdk/client-s3`, `s3-request-presigner`, `forcePathStyle` when `R2_ENDPOINT` is set) and `register-asset.handler.ts`.
- [ ] **Step 3:** verify tests green.
- [ ] **Step 4:** commit `feat: add media storage port with S3-compatible adapter`.

---

## Task 8: Content HTTP surface

- [ ] **Step 1 (test first):** `content.controller.e2e-spec.ts` — `GET /content/products` returns published only, never a draft; `GET /content/products/:slug` returns `404` for a draft or unknown slug; `GET /content/preview/products/:id` returns `401` without a token, `401` on an expired token, the draft with a valid one; `POST/PATCH /admin/content/*` return `403` without `role: admin`; `POST /admin/media/upload-url` returns `400` on a bad mime; `GET /catalog/availability?skus=` returns `{ sku, available, priceUah, isMadeToOrder }` per sku and `404`s an unknown sku.
- [ ] **Step 2:** implement the three controllers plus DTOs (`class-validator` at the edge, shared Zod for bodies), the admin role guard, the preview-token HMAC helper, and `catalog.controller.ts`.
- [ ] **Step 3:** verify e2e green; hit each route with `curl` once by hand and paste the output into the task notes.
- [ ] **Step 4:** commit `feat: add content, admin content, media and availability endpoints`.

---

## Task 9: Outbox worker → revalidate

- [ ] **Step 1 (test first):** `outbox-publisher.worker.spec.ts` — a `content.published` row calls the web revalidate URL with `Authorization: Bearer $REVALIDATE_SECRET`; a non-2xx leaves the row unsent and retried with backoff; a 2xx marks it sent; a row already sent is never sent twice.
- [ ] **Step 2:** implement the worker (`@nestjs/schedule`, `fetch`, capped retries, structured log with `orderNumber`-style ids where relevant).
- [ ] **Step 3 (test first, web side):** `app/api/revalidate/route.spec.ts` — `401` with no or wrong bearer; with the right one, `revalidateTag` is called with `catalog` and `product:{slug}`; a malformed body still `200`s after revalidating `catalog` only.
- [ ] **Step 4:** implement `app/api/revalidate/route.ts`.
- [ ] **Step 5:** verify both suites green.
- [ ] **Step 6:** commit `feat: deliver publish events to Next.js revalidation`.

---

## Task 10: Seed demo catalog

- [ ] **Step 1:** write `scripts/seed-content.ts` — 6 published products (gold 585 ×2, gold 750 ×2, silver 925 ×2), 3–12 variants each with real ring sizes, one collection, stones on three of them, `media_asset` rows for images uploaded to the MinIO bucket from `scripts/fixtures/`. Upsert by slug so re-runs are safe.
- [ ] **Step 2:** add `seed:content` to `apps/api/package.json`.
- [ ] **Step 3:** verify — run it twice; row counts identical after the second run; `curl localhost:4000/content/products | jq length` returns `6`.
- [ ] **Step 4:** commit `feat: add idempotent content seed script`.

---

## Task 11: Web content client and Lexical serializer

- [ ] **Step 1 (test first):** `shared/richtext/serializer.spec.tsx` — renders paragraph, heading, bold/italic, unordered list, link with `rel="nofollow noopener"`; throws on an unknown node; renders nothing for an empty doc. `shared/api/content.spec.ts` — requests carry the right `next.tags`, a non-2xx throws a typed error, and the client refuses to run in a browser context.
- [ ] **Step 2:** implement `shared/richtext/{schema.ts,serializer.tsx}` (server component, `@lexical/headless` types) and `shared/api/content.ts`.
- [ ] **Step 3:** verify tests green.
- [ ] **Step 4:** commit `feat: add content API client and Lexical React serializer`.

---

## Task 12: Storefront shop and product pages

- [ ] **Step 1:** add `shop`, `product`, `spec` keys to `apps/web/messages/{uk,en}.json` (name/price/добавити в кошик, метал, проба, вага, розмір, камені, сертифікат, made-to-order, out of stock).
- [ ] **Step 2:** add `images.remotePatterns` for `NEXT_PUBLIC_CDN_BASE_URL` (and the MinIO host in dev) to `next.config.ts`.
- [ ] **Step 3:** implement `/[locale]/(storefront)/shop/page.tsx` — SSG, `revalidate = 3600`, `generateStaticParams` over locales, grid of cards (image with `lqip` blur, localized name, price from the cheapest variant, out-of-stock badge).
- [ ] **Step 4:** implement `/[locale]/(storefront)/product/[slug]/[sku]/page.tsx` — SSG over locales × published skus, gallery, localized name and Lexical description, spec block, variant picker linking sibling skus, `notFound()` on an unknown slug or sku, `generateMetadata` from `seo` with `hreflang` pair, `Product` + `Offer` JSON-LD, disabled add-to-cart stub.
- [ ] **Step 5:** client stock call — `features/product` fetches `GET /catalog/availability?skus=` on mount and disables sold-out variants.
- [ ] **Step 6:** verify — `pnpm --filter @art-mento/web build` prints 12 static shop pages and 2 × sku product pages; visit `/uk/shop` and `/en/shop`, open a product, check a sold-out variant is disabled; `pnpm --filter @art-mento/web lint` and `type-check` clean.
- [ ] **Step 7:** commit `feat: add SSG shop and product pages over own content API`.

---

## Task 13: Admin editor

- [ ] **Step 1:** `app/admin/layout.tsx` — admin-role gate, English-only shell, `noindex` metadata, nav (Products · Media · Orders).
- [ ] **Step 2:** `features/content-editor` — product table (`@tanstack/react-table`: name, status, sku count, price range, updated, search, status filter).
- [ ] **Step 3:** product form: uk/en tabs for name, description (Lexical editor), SEO; specs section; stones repeater; variant grid generated from metal colors × sizes with per-row sku, price, weight; debounced autosave `PATCH` for drafts only; publish bar with Save draft · Preview · Publish and a revision list with restore.
- [ ] **Step 4:** `features/media-library` — grid, presigned upload straight to the bucket, dimension and `lqip` computation in the browser, alt text per locale, focal point picker, delete blocked when referenced.
- [ ] **Step 5 (test):** component tests for the variant-grid generator (4 colors × 12 sizes → 48 rows, sku suggestions unique, edits preserved on regeneration) and for the form's Zod rejection of a bad price.
- [ ] **Step 6:** verify by hand — create a product, upload an image, save a draft, publish, see `/uk/shop` show it after the revalidate call, edit and republish, restore a revision.
- [ ] **Step 7:** commit `feat: add /admin content editor and media library`.

---

## Task 14: Draft preview

- [ ] **Step 1 (test first):** `app/api/preview/route.spec.ts` — `401` on a bad or expired token; a valid token enables draft mode and redirects to the product path; `/api/preview/exit` clears it.
- [ ] **Step 2:** implement both routes; make `shared/api/content.ts` read the draft endpoint when `draftMode().isEnabled`, with `no-store`; add `X-Robots-Tag: noindex` for draft responses; add a floating "exit preview" bar.
- [ ] **Step 3:** verify — Preview button in `/admin` opens the unpublished product; the same URL without a token is a `404`; exiting returns the published page.
- [ ] **Step 4:** commit `feat: add signed draft preview with Next.js draft mode`.

---

## Task 15: CI, docs and finish

- [ ] **Step 1:** extend `.github/workflows/ci.yml` — MinIO service container next to Postgres and Redis, `migration:run` before API e2e, dummy `REVALIDATE_SECRET`/`PREVIEW_SECRET`/R2 vars, keep lint → type-check → unit → e2e → web build.
- [ ] **Step 2:** verify CI green on a pushed branch.
- [ ] **Step 3:** re-read `docs/catalog-data-model.md`, `docs/system-design.md`, `docs/frontend-architecture.md` and `docs/backend-architecture.md` against what shipped; fix any drift in the docs, not in the code, unless the code is wrong.
- [ ] **Step 4:** **REQUIRED SUB-SKILL:** superpowers:requesting-code-review, then superpowers:finishing-a-development-branch.

---

## Self-Review

**Spec coverage:** content context §3 → Tasks 3–8 · data model §2 → Task 3 · editor §4 → Task 13 · storefront §5 → Task 12 · revalidate §5 → Task 9 · preview §5 → Task 14 · media §6 → Tasks 7, 13 · env §7 → Task 1 · deps §8 → Tasks 1, 11, 13 · seed §9 → Task 10 · tests §10 → every task, test first · out of scope §11 → untouched.

**Risks:**
- Task 13 is the biggest single task and the one that has no hosted-CMS equivalent to lean on. If it grows past a day, split it: table → form → variant grid → media.
- Lexical is the one dependency with a real learning cost. The serializer (Task 11) is independent of the editor (Task 13), so a swap to a different editor later touches only Task 13.
- MinIO stands in for R2 locally. Both are S3 API, but presigned-URL edge cases differ; Task 7 must also be smoke-tested against the real R2 dev bucket before deploy.

**Placeholder scan:** no TBD or TODO left.
