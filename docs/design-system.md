# Design System

> **Decision:** Tailwind v4 with CSS variable tokens, plus shadcn/ui components copied into our repo. Style is editorial: photos lead, type is quiet, interface stays out of the way.

## Context

In jewelry the photo is the product. Anything the interface adds competes with it. Our reference shops agree: SOVA, Mejuri and Missoma all use almost no color in the chrome, a lot of whitespace, and large images.

At the same time the category converts at about 1.19%, so the spec block, size help and trust signals must be impossible to miss. The system must be quiet and clear at once.

## Decision

| Area | Pick | Why |
|---|---|---|
| CSS | Tailwind v4 with `@theme` tokens, already installed | fast, no runtime, tokens are plain CSS variables |
| Components | shadcn/ui copied into the repo, not a dependency | Radix accessibility inside, full freedom to restyle, no version conflicts |
| Icons | Lucide | comes with shadcn, one visual family |
| Motion | CSS transitions and `tailwindcss-animate`. Motion library only for the gallery | jewelry pages should feel calm |
| Type | one serif display face and one neutral sans, self-hosted with `next/font` | editorial contrast without a third family |
| Dark mode | **not in v1** | our photos are shot on light backgrounds. Dark mode would need a second photo set |

We rejected MUI and Mantine. We would override their styles on every screen, and their look is easy to recognise as a template.

## Tokens

Defined once in `app/globals.css` under `@theme`. Components use utilities only. No raw hex in components.

```css
@theme {
  /* neutrals: the whole interface palette */
  --color-ink-900: #14110f;   /* text, headings */
  --color-ink-600: #56504b;   /* secondary text */
  --color-ink-300: #b8b0a8;   /* borders, disabled */
  --color-paper:   #ffffff;   /* surfaces */
  --color-sand-50: #faf7f3;   /* page background, cards */
  --color-sand-100:#f2ece5;   /* hover, soft fills */

  /* accents: used rarely, never for decoration */
  --color-gold-500:#a8802a;   /* price, primary button border */
  --color-gold-100:#f0e4c9;
  --color-sale:    #b3261e;   /* discount badge, error */
  --color-success: #2f6b46;

  --font-display: 'Cormorant Garamond', Georgia, serif;
  --font-sans:    'Inter', system-ui, sans-serif;

  --radius-sm: 2px;  --radius-md: 4px;  --radius-lg: 8px;   /* almost square, not SaaS-like */
  --shadow-card: 0 1px 2px rgb(20 17 15 / 0.06);
}
```

Every text and background pair here passes WCAG AA at its intended size. `ink-300` is only for borders and disabled states, never for body text.

## Type scale

| Role | Font | Size / line height | Use |
|---|---|---|---|
| Display | display, 300 | 48–72 / 1.05 | home hero, collection headers |
| H1 | display, 400 | 32–40 / 1.15 | product title, category title |
| H2 | display, 400 | 24–28 / 1.2 | section headers |
| Body | sans, 400 | 16 / 1.6 | descriptions, guides |
| Small | sans, 400 | 14 / 1.5 | spec rows, help text |
| Micro | sans, 500, uppercase, `0.08em` tracking | 11–12 | badges, labels, menu |
| Price | sans, 500, tabular numbers | 18–24 | never the display face. Numbers must be clear |

Ukrainian text is about 15% longer than English. We test components with `uk` copy, and menu labels never depend on a fixed width.

## Spacing and layout

Base scale is 4 px (`1 = 4px`). Section spacing is 64 / 96 / 128 px on desktop and 40 / 56 / 72 px on mobile. Content is max 1280 px wide with 24 px gutters. Hero and editorial blocks go full width.

Product grid: 2 columns on mobile, 3 on tablet, 4 on desktop, `gap-6`. Cards use a 3:4 `aspect-ratio` so nothing jumps while images load.

## Components we need

**Catalog:** `ProductCard` (image, badges, name, price with old price, quick view) · `FacetRail` (grouped accordions, value with count, zero results hidden) · `ActiveFacetChips` · `SortSelect` · `Pagination` with a "show 20 more" button · `EmptyState`.

**Product page:** `Gallery` (thumbnails, pinch zoom, hover zoom on desktop, lazy 360°) · `VariantPicker` (radio groups for size, metal color, carat. Sold-out options disabled with a reason) · `SizeHelpDrawer` (opens from the picker, never navigates away) · `PriceBlock` (price, old price, discount, installment hint) · `SpecTable` (артикул, metal, color, проба, вага, stones, certificate) · `EngravingEditor` (canvas preview, character counter, font choice) · `StockBadge` (in stock, made to order in N days, sold out) · `Accordions` (delivery, care, packaging, warranty) · `AddToCart` and `OneClickBuy` · `RelatedRail` (complete the look, recently viewed).

**Commerce:** `CartDrawer` · `LineItem` with engraving summary · `CheckoutStepper` · `ShippingOptionList` (carrier, price, days) · `PaymentMethodList` · `OrderSummary` · `TrackOrderForm`.

**Content and trust:** `CollectionHero` · `EditorialBlock` (image and text, alternating sides) · `GuideArticle` · `TrustRow` (assay mark, warranty, 14-day exchange, secure payment) · `BoutiqueCard` · `Breadcrumbs`.

**Badges** use the same words as our reference: `NEW`, `SALE −42%`, `OUTLET −60%`, `PRICE OF WEEK`, `ENGRAVABLE`, `GIA`. Micro type, one accent color, never more than two badges per card.

## Rules

1. **Photo first.** No gradients or decorative shapes over product photos.
2. **One accent per screen.** Gold marks the price or the main button, not both.
3. **Almost square corners.** Use `radius-sm` and `radius-md`. Pill shapes look like a consumer app, not a jewelry brand.
4. **Spec rows are always complete.** A missing проба or weight shows "—". We never hide the row, because tag data is expected by law.
5. **Size help is one click from any size input.**
6. **Focus rings stay visible.** Change their color, never remove them.
7. **Skeletons match final sizes** so the grid does not jump.

## Trade-offs

- shadcn components live in our repo, so upstream fixes need a manual update. In return we control the look completely.
- No dark mode in v1 means emails and artifacts can assume a light background. We revisit only with a matching photo set.
- Two self-hosted font families with tabular numbers are about 90 kB. We subset to Latin and Cyrillic and preload only the display weight used above the fold.

## Related

[[frontend-architecture]] · [[site-map]] · [[market-research]]
