# Catalog Data Model

> **Decision:** we run our own CMS. The `content` context in the API owns the product document and its variant list. The `inventory` context owns stock and reservations. Both live in one PostgreSQL, in separate schemas, and meet on `sku`. Price is fixed per variant, in UAH.

## Context

One jewelry item is not one thing to sell. "Каблучка The Diamond Times" exists as carat × metal color × ring size. SOVA lists sizes 15–18.5 with half steps, and each combination has its own артикул.

Editors need to write text, upload photos and build collection stories. The shop needs to never sell the same physical ring twice. Those are two different jobs with two different risks, so they are two contexts — but not two databases. A hosted CMS would add a second data plane, a webhook we can lose, and a drift check we have to run every night. We own the editor instead.

## Decision

| Data | Owner | Reason |
|---|---|---|
| Text, photos, specs, SEO, collections | `content` schema | editor workflow, revisions, no deploy to change content |
| Variant list, артикул, price | `content` schema | the variant list is content. Marketing sets prices |
| Stock count, reservations, sold-out state | `inventory` schema | needs transactions. `SELECT … FOR UPDATE` on one row |
| Orders and order lines | `orders` schema | financial record, must not change later |
| Engraving settings (allowed, max chars, fonts, price) | `content` schema | an editorial rule per product |
| Engraving text from the buyer | `orders` schema, on the order line | customer data, not content |

Contexts never join across schemas in SQL. `inventory` asks `content.publicApi.getVariant(sku)`, `content` asks `inventory.publicApi.getAvailability(skus)`. One database gives us one transaction and one backup; separate schemas keep the language apart. See [[backend-architecture]].

## Content: product document

Stored as one row in `content.product` plus child rows for variants and stones. Localized fields are `jsonb` shaped `{ uk, en }`. Rich text is Lexical JSON, validated by a Zod node schema on write.

```ts
product {
  id, slug,                               // slug + sku build the product URL
  name:        { uk, en }                 // localized string
  description: { uk, en }                 // Lexical JSON
  aboutCollection?: { uk, en }            // Lexical JSON. SOVA tab "ПРО КОЛЕКЦІЮ"
  careNotes?:  { uk, en }                 // Lexical JSON

  type: 'ring' | 'earrings' | 'necklace' | 'pendant' | 'bracelet' | 'chain' | 'other'
  subtype?: string                        // wedding-band, signet, hoop, stud…
  collectionId?: uuid                     // → content.collection
  gender?: 'women' | 'men' | 'unisex'

  metal: 'gold' | 'silver'
  metalColors: ('white' | 'yellow' | 'red')[]   // colors this item exists in
  fineness: '585' | '750' | '925'               // проба. Required on the tag by law
  coating?: 'rhodium' | 'gold-plated' | 'none'
  hasAssayMark: boolean                         // Ukrainian state assay mark (ПКМУ №460)

  stones: [{
    kind: 'diamond' | 'sapphire' | 'emerald' | 'ruby' | 'topaz' | 'amethyst'
        | 'opal' | 'pearl' | 'zirconia' | 'enamel' | 'ceramic' | 'none'
    color?: string                              // colourless, blue, black, cognac…
    caratTotal?: number
    count?: number
    cut?: string
    origin?: 'natural' | 'lab-grown' | 'synthetic'
    certificate?: { lab: 'GIA' | 'IGI' | 'other', number: string, assetId?: uuid }
  }]

  averageWeightGrams: number                    // "Середня вага". Required on the tag
  dimensionsMm?: { length, width, height }
  shippingWeightGrams: number                   // with packaging, for carrier prices

  images: [{ assetId, alt: { uk, en }, focal: { x, y }, order }]   // first is the card image
  videoAssetId?: uuid                            // 360° spin. Phase 2

  engraving?: { enabled: boolean, maxChars: number, fonts: string[], priceUah: number,
                previewAnchor: { x, y, rotation } }   // where preview text is drawn
  madeToOrderDays?: number                       // shown on the product page and in checkout

  variants: [{
    sku: string                                  // артикул. Appears in the URL
    metalColor: 'white' | 'yellow' | 'red'
    size?: string                                // ring 15–22.5 in 0.5 steps. Bracelet and chain in cm
    caratTotal?: number                          // when carat is a choice
    priceUah: number                             // integer kopiyky
    compareAtPriceUah?: number                   // old price for discounts
    weightGrams?: number                         // exact weight if it changes by size
  }]

  tags: ('new' | 'bestseller' | 'outlet' | 'price-of-week' | 'engravable' | 'certificate')[]
  seo: { title: { uk, en }, description: { uk, en }, ogAssetId? }
  relatedProductIds: uuid[]                      // "Доповни свій образ"
  status: 'draft' | 'published' | 'archived'
  publishedAt?, updatedAt
}
```

Content tables next to `product`: `collection` (name, story, hero image, order), `mediaAsset` and `productRevision`. Planned, not built yet: `facetLanding` (category plus filter pair plus SEO text, read by `generateStaticParams`), `guide` (ring size, carat, care), `boutique` and `redirect` (`from`, `to`, `permanent`).

## Drafts, revisions and preview

- Every save writes a row into `content.productRevision` (full document snapshot, author, timestamp). There is no `currentRevisionId` pointer: `content.product` always holds the live document, and a revision is history, not the source the storefront reads.
- `product.publishedHash` is a stable hash of the published content. Publishing compares it with the hash of the current document: different means the storefront tags get purged, identical means the publish is a no-op. Without it, a republish after an edit could not tell whether anything actually changed, because the aggregate is loaded fresh on every request.
- `status: draft` documents are invisible to storefront queries. They are readable through the preview endpoint with a signed token, which Next.js draft mode uses.
- Revisions are our content history and our undo. They are in the nightly `pg_dump`, so content and orders restore together to the same moment. See [[deployment-platform]].

## Media

Photos and certificate files live in Cloudflare R2 and are served from `cdn.artmento.com` behind Cloudflare. `content.mediaAsset` holds `key`, `mime`, `width`, `height`, `bytes`, `lqip` (tiny base64 blur), `alt` as `{ uk, en }`, `checksum` and `ready`, which stays `false` until the object is confirmed in the bucket. `/admin` uploads straight to R2 with a presigned `PUT`, then registers the asset; the API never proxies bytes. An asset carries its own `alt` per locale, which a product image may override, and the focal point lives on the product image rather than the asset, because the same photo can be cropped differently in two places. Resizing is `next/image` with sharp, cached on disk and in front of Cloudflare. An asset row is never hard-deleted while a document references it.

## PostgreSQL: stock and orders

```ts
inventory.stockItem {                 // one row per артикул
  sku: string  @pk                    // FK-by-convention to content variant, not a SQL join
  stockCount: number
  reservedCount: number               // held by orders that are not paid yet
  isMadeToOrder: boolean
  updatedAt
}

inventory.stockReservation {
  id, sku, orderId, quantity,
  expiresAt                           // a cron job releases it if payment never arrives
}

orders.orderItem {                    // price copy. We never read the price from the catalog again
  id, orderId, sku, productId,
  nameSnapshot: { uk, en },
  specSnapshot: jsonb,                // metal, fineness, weight, size, stones, certificate
  unitPriceUah, quantity,
  engraving?: { text, font, priceUah },
  madeToOrderDays?: number
}
```

A new variant creates its `stockItem` row in the publish transaction, with `stockCount: 0`. There is nothing to sync afterwards and nothing to drift.

Removing a variant deletes its `stockItem` row in the same transaction as the save, unless something is reserved against it. Deleting beats keeping the row: skus are generated from metal colour and size, so an editor who removes a variant and re-adds it later would otherwise inherit the old count and oversell rings that were never counted. The price of that choice is that stock numbers for a removed variant are gone, and an operator re-enters them.

We keep `specSnapshot` because ПКМУ №460 requires alloy, проба, mass, size and stone data on sale documents. Content can change after the sale, so the order must show what the buyer actually bought.

## Stock rules

- Available quantity = `stockCount − reservedCount`.
- We create the reservation inside the order transaction, with `SELECT … FOR UPDATE` on the sku row. Two buyers cannot take the last ring.
- Made-to-order variants ignore stock. They show `madeToOrderDays` instead of "В наявності".
- The product page is static, so the browser asks for stock on load: `GET /catalog/availability?skus=…`. The server checks the price again at checkout. If it does not match, the order stops. We never change the price quietly.

## Currency

Base currency is **UAH**. Prices are written, stored and charged in UAH inside Ukraine. For visitors abroad we show `USD` or `EUR`, converted with an NBU rate cached in Redis for one hour. International checkout charges the converted amount through Stripe. Editors never enter two prices.

## Trade-offs

- We own the editor. That is the real cost of this decision: the variant grid, the localized fields, the Lexical editor and the media library are ours to build and keep working. In exchange there is no second data plane, no publish webhook to lose, and no nightly drift check.
- An item with 4 colors and 12 sizes is 48 variant rows. `/admin` generates the grid from chosen colors × sizes, so an editor fills a table, not 48 forms.
- Rich text as Lexical JSON needs our own React serializer. It also means no HTML injection and text we can query.
- Adding a new filter field later, for example chain thickness, is cheap: one column or one key, one migration, one rail entry. Adding a new **pricing** rule, for example weight times gold rate, is not cheap. It is out of scope.

## Related

[[market-research]] · [[site-map]] · [[backend-architecture]] · [[system-design]]
