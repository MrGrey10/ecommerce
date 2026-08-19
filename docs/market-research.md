# Market Research — Jewelry E-commerce

> **Decision:** [SOVA Jewels](https://sovajewels.com/) is our main reference shop. Our feature list comes from six shops and from category numbers, not from personal taste.

## Context

Art Mento sells jewelry online: gold 585/750, silver 925, stones. Buyers are in Ukraine and abroad.

Jewelry is a hard category to sell online:

| Number | Value | What it means for us |
|---|---|---|
| Conversion rate | **1.19%** on average. Lowest of all retail. Range 0.95–1.46% | We need every trust element from day one. Reviews and guides are not "later" work. |
| Return rate | **17–20%** | Returns cost more than ads. |
| Main return reasons | wrong ring size, stone or metal color looks different, gift does not fit | Size tools and good photos make money. They are not decoration. |

Two rules follow from this. Size help must be close to every size input. Specs must be full, so a buyer never has to guess.

## Shops we studied

| Shop | Segment | What we take from it |
|---|---|---|
| **SOVA Jewels** (UA) | own brand, gold + diamonds, 50 stores | Main reference: menu, facet URLs, product page, service pages, promo system |
| Укрзолото (UA) | gold retail, 250+ stores | "Warranty forever" message, installments, gold trade-in, loyalty program |
| Minimal (UA) | demi-fine, 9 stores | Ring size PDF to print, engraving, 14-day exchange, 18-month warranty |
| Missoma (UK) | demi-fine | Size guides inside the menu, `Engravable` subcategory, `Shop By` menu, styling content |
| Mejuri (CA) | demi-fine | Footer as a help center: care, materials, size guides. Membership tier |
| Brilliant Earth (US) | bridal | Stone certificates, carat words, free resizing, video appointments |

## What all serious shops have

| Feature | Seen in | Our plan |
|---|---|---|
| Catalog split by type first: rings, earrings, necklaces, bracelets, chains, pendants | all six | v1 |
| Filters: metal, проба, stone, stone color, collection, price | SOVA, Minimal, Missoma | v1 |
| Result count next to each filter value | SOVA | v1 |
| Big zoom, 360° video, photo on a model | all six | v1: zoom and model photo. 360° video later |
| Full spec block: артикул, metal, color, проба, weight, stone, carat, size | SOVA, Укрзолото | v1 |
| Size guide next to the size picker | SOVA, Missoma, Minimal | v1 |
| Engraving with live preview | Monica Vinader (+45% on such items), Minimal, Missoma | v1 |
| Reviews on the product page | Missoma, Mejuri | Phase 2 |
| Collection story and lookbook | SOVA, Missoma | v1 |
| Cross-sell: complete the look, recently viewed | SOVA | v1 |
| Service pages: delivery, returns, care, warranty, packaging | all six | v1 |
| Loyalty club | SOVA, Укрзолото, Mejuri, Minimal | Phase 3 |
| Store list, pickup, appointments | SOVA, Укрзолото, Mejuri | Phase 2, behind a flag |
| Installments (розтермінування) | SOVA, Укрзолото, Minimal | Phase 2 |
| One-click buy: phone only, no cart | SOVA | **v1** |
| Gift hint to a partner ("Натякнути") | SOVA | Phase 2 |
| Repair status page | SOVA | Phase 3 |
| Custom and corporate orders | SOVA, Guzema | v1: request form |

## SOVA details we copy directly

- **Filters are real paths. Sorting is a query string.** Example: `/ua/koltsa/f/vstavki-is-diamant/` versus `/ua/koltsa/?sort=…&page=2`. Filter pages can rank in Google. Sort links never get indexed.
- **One product page holds all variants.** Axes: carat, metal color, size 15–18.5 with half steps. Each combination has its own артикул.
- **Артикул is part of the product URL.** Staff and stores speak in артикул, so it must be visible in the link.
- **Full JSON-LD set:** `Organization`, `WebSite` with `SearchAction`, `Product`, `BreadcrumbList`.
- **Promo system is a real feature.** Promo codes, −3% for online payment, campaign pages like `/outlet/` and `/aktsiya-50/`, badges on cards: NEW, SALE −42%, OUTLET −60%, PRICE OF WEEK.
- **Header knows the country.** A "delivery country" selector changes shipping options and prices.

## Ukrainian rules we must follow

Source: ПКМУ №460 from 25.03.1999, "Правила роздрібної торгівлі ювелірними … виробами".

1. **Assay mark.** We may sell precious metal items only with the Ukrainian state assay mark (державне пробірне клеймо). So `hasAssayMark` is a required field, and the warranty page must mention it.
2. **Tag data is required.** Maker or trademark, item name or code, alloy and проба, mass, ring or bracelet size, stone name and mass. Used items need the mark "виріб був у вжитку". Our product page and order documents must show the same fields. This is why the data model has many spec fields.
3. **Returns.** Precious metal items of good quality usually cannot be returned. Exchange within 14 days is possible only if the item is unworn and sealed, with tag, stone certificate, receipt and packaging. So `/help/exchange-returns` must list exact conditions, and the return flow must record proof.
4. **Публічна оферта** needs its own page, linked from checkout.

## What we do not build

- **Engagement ring builder** (choose setting, then choose a loose stone). Brilliant Earth uses it, but it is a large subsystem. Our stones come as fixed variants of a finished item.
- **Price from gold weight and daily rate.** SOVA sets a price per артикул. Fixed price per variant is simpler and normal in Ukraine.
- **Russian locale.** SOVA has `/ua/`, `/` (ru) and `/en/`. We ship `uk` and `en` only.
- **AR try-on.** Expensive to build, small gain at our catalog size. We can revisit if returns go above 20%.

## Where each finding is used

| Finding | Document |
|---|---|
| Catalog types and filter values | [[site-map]] menu, [[catalog-data-model]] fields |
| проба, weight, stone, certificate on the tag | [[catalog-data-model]] product and `specSnapshot` |
| Size problems cause returns | [[design-system]] `SizeHelpDrawer`, [[site-map]] `/guides/ring-size` |
| Engraving raises conversion | [[catalog-data-model]] engraving config, [[frontend-architecture]] `features/engraving` |
| Filter pages bring traffic | [[site-map]] filter URL rule, `facetLanding` documents |
| One-click buy | [[backend-architecture]] orders, [[system-design]] one-click flow |
| Returns have legal conditions | `/help/exchange-returns`, return fields in [[backend-architecture]] |
| Promo system | [[site-map]] `/promo`, [[design-system]] badges |

## Sources

- [Jewelry ecommerce benchmarks — conversion & AOV](https://branvas.com/blogs/news/jewelry-ecommerce-benchmarks-conversion-rate-aov)
- [Ecommerce return rate by category](https://branvas.com/blogs/news/ecommerce-return-rate-by-category)
- [Jewelry returns & sizing SOPs](https://branvas.com/blogs/news/jewelry-returns-sizing-sops)
- [12 key features for a jewelry ecommerce website](https://www.indianwebsitecompany.com/blog/12-key-features-to-have-on-your-jewelry-ecommerce-website)
- [Shopify jewellery store examples (Mejuri, Missoma, Monica Vinader)](https://www.skailama.com/blog/shopify-jewellery-store-examples)
- [ПКМУ №460 — Правила роздрібної торгівлі ювелірними виробами](https://zakon.rada.gov.ua/go/460-99-%D0%BF)
- [Обмін і повернення ювелірних виробів — умови](https://diamant.ua/articles/vozvrat-zolotykh-ukrasheniy-v-yuvelirnyy-magazin/)
- Checked live: [sovajewels.com](https://sovajewels.com/), [ukrzoloto.ua](https://ukrzoloto.ua/uk/), [minimal.com.ua](https://minimal.com.ua/ua/), [missoma.com](https://www.missoma.com), [mejuri.com](https://mejuri.com), [brilliantearth.com](https://www.brilliantearth.com)

## Related

[[site-map]] · [[catalog-data-model]] · [[design-system]]
