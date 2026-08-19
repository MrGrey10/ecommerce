# Site Map & URL Architecture

> **Decision:** catalog is split by product type first. Filters are real paths. Sorting and pages are query strings. Locale is a path prefix: `/uk`, `/en`. This is the SOVA scheme with small changes.

## Context

We have a few hundred items in six product types. Each type has 3–8 filter dimensions.

Two needs conflict. Google wants many stable links it can crawl. Buyers want one page where they can filter. Our rule solves both. Filter combinations that people really search for get a real URL and real text on the page. Everything temporary stays in the query string and is not indexed. Temporary means sort order, page number and price slider.

## URL rules

| Thing | Format | Indexed |
|---|---|---|
| Locale | prefix `/uk/…` or `/en/…`. `/` redirects by `NEXT_LOCALE` cookie, then `Accept-Language`, then `uk` | yes |
| Category | `/uk/shop/rings` | yes |
| Filter page | `/uk/shop/rings/f/stone-is-diamond`. Two filters: `/f/stone-is-diamond+metal-is-gold` | yes, up to 2 filters |
| Three or more filters, price slider | `?stone=diamond&metal=gold&price=10000-20000` | no. `noindex, follow` |
| Sort and page | `?sort=popular&page=2` | no. `noindex, follow`, canonical points to the clean category |
| Product | `/uk/p/{slug}-{sku}`. Артикул is in the link, same as staff and stores use | yes |
| Search | `/uk/search?q=…` | no |
| Studio and admin | `/studio`, `/admin`. No locale prefix | no |

Slugs are in English for both locales. We use `/uk/shop/rings`, not `/uk/shop/kabluchky`. Reason: one route tree, no slug translation table, no broken links when copy changes. Ukrainian words live in titles and text, not in paths.

## Map

```
/[locale]
  /                                  home: new drop, collections, bestsellers, journal, trust row
  /shop                              full catalog with filter rail
    /shop/rings                      wedding-bands · engagement · signet · stacking · sets
    /shop/earrings                   studs · hoops · huggies · drops · sets
    /shop/necklaces  /shop/pendants  /shop/bracelets  /shop/chains  /shop/other
    /shop/{category}/f/{filter}      filter page with its own text and links
  /collections  /collections/{slug}  collection story and its items
  /shop-by/new-in · bestsellers · engravable · gifts · under-{price}
  /outlet  /promo  /promo/{slug}     campaigns. Badges: NEW, SALE, OUTLET, PRICE OF WEEK
  /p/{slug}-{sku}                    product page
  /search?q=
  /custom-order                      custom order form, manual quote after
  /gifts  /gifts/gift-card
  /guides/ring-size · chain-length · carat · materials · jewelry-care · engraving
  /journal  /journal/{slug}
  /about  /about/production  /contact  /corporate-orders
  /boutiques  /boutiques/{slug}  /appointment          behind NEXT_PUBLIC_HAS_BOUTIQUE
  /help/delivery-payment · exchange-returns · warranty · packaging · faq
  /cart  /checkout  /order/success  /order/track
  /account  /account/orders  /account/addresses  /account/wishlist
  /legal/public-offer · terms · privacy · cookies
/admin                               content editor, media library, orders, statuses, stats. Role admin only
/api/revalidate  /api/preview        publish hook from the API, draft mode
/api/webhooks/*                      payment hooks
/sitemap.xml  /robots.txt  /opensearch.xml
```

## How each page type is rendered

| Pages | Method | Reason |
|---|---|---|
| Home, collections, guides, journal, about, help, legal | **SSG + ISR** every hour, plus the publish hook | pure content, must be fast and crawlable |
| Category and filter pages | **SSG** for the chosen list, ISR every hour | these pages bring organic traffic |
| Random filter combinations, search | **SSR** | too many options to prebuild |
| Product page | **SSG + ISR**. Stock and price are checked again in the browser on load | content is stable, stock is not |
| Cart, checkout, account, order tracking | **dynamic, no cache** | per user and per session |
| Admin (editor, media, orders) | dynamic, `noindex` | logged-in tools |
| Draft preview of any page | dynamic, `no-store`, `noindex` | editor checks before publish |

The list of filter pages lives in content as `facetLanding` rows. Marketing can add a new filter page in `/admin` without a deploy, because `generateStaticParams` reads that list from `GET /content/facet-landings`.

## Navigation

- **Header:** logo, Collections, six product types, full catalog, Outlet and Promo, search, locale and currency, wishlist, cart. Each type opens a menu with subtypes, top filters and one collection banner.
- **Filter rail on category pages:** metal, проба, metal color, stone, stone color, size, price range, collection, tag (new, engravable, with certificate, discount). Every value shows a count. Values with zero results are hidden, not greyed out.
- **Footer is a help center** (Mejuri style): Catalog, Help, Guides, About, Services. Every guide is one click away from any page. This is the cheapest way to cut size-related returns.
- **Product page links:** "What is my size?" next to the size picker, "What is carat?" next to carat. Guides open in a drawer. The buyer never leaves a half-configured item.

## SEO rules

- JSON-LD where it applies: `Organization` and `WebSite` with `SearchAction` on the root, `BreadcrumbList` everywhere, `Product` with `Offer` (`availability`, `priceCurrency`, `sku`) on product pages, `ItemList` on category pages, `Article` in the journal, `FAQPage` in help, `LocalBusiness` on boutique pages.
- `hreflang` pairs for `uk` and `en`, plus `x-default` to `uk`.
- One canonical per filter combination. Query pages with many filters point to the closest filter path.
- `sitemap.xml` is built from content (products, collections, filter pages, journal) plus a static route list. The publish hook revalidates it.
- Breadcrumbs appear on the page and in JSON-LD. Chain matches SOVA: Головна → Каталог → Category → Product.

## Redirects, robots and launch

- **Redirects** live in content as `redirect` rows (`from`, `to`, `permanent`). `next.config.ts` reads them at build from `GET /content/redirects`. Renamed products and closed collections go here, not into custom middleware.
- **`robots.txt`** allows everything except `/admin`, `/api`, `/account`, `/checkout`, `/cart`, `/search`, and any URL with `?sort=` or `?page=`.
- **Sold-out items stay online** with an `OutOfStock` offer and a "notify me" form. Deleting them throws away rankings and links.
- **Campaign pages** (`/promo/{slug}`) have an end date. After it, they redirect to their category with a 301. They never return 404.
- **Launch checklist:** locale redirect works, `hreflang` pairs match both ways, sitemap submitted for both locales, filter pages crawlable, staging returns `X-Robots-Tag: noindex`.

## Trade-offs

- The list of filter pages must stay short and curated. Free-form filter paths would create thousands of thin pages. The rail creates query URLs by default, and only `facetLanding` documents get a path.
- The `{sku}` part makes product URLs fixed per variant group. If a name changes, the slug changes, so we need the redirect list.
- English slugs mean Ukrainian keywords sit in titles, H1 and text. That is fine, because Google ranks content, not slug words.

## Related

[[market-research]] · [[catalog-data-model]] · [[frontend-architecture]] · [[system-design]]
