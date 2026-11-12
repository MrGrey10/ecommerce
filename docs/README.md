# Art Mento — Documentation

Jewelry shop for Ukraine and export: gold 585/750, silver 925, stones.
Main reference shop: [SOVA Jewels](https://sovajewels.com/).

Each document answers three questions: **what we pick**, **why we pick it**, **where it is used**. Each one stays under 200 lines.

## Product decisions

- [Market Research](market-research.md) — six shops we studied, category numbers, Ukrainian rules, feature list
- [Site Map & URL Architecture](site-map.md) — page tree, filter URLs versus query strings, render method per page, SEO rules
- [Catalog Data Model](catalog-data-model.md) — our own CMS: content and variants in the `content` schema, stock in `inventory`. проба, carat, certificates, engraving
- [Backend Architecture](backend-architecture.md) — NestJS modules, order states, webhook safety, error format, API list
- [Frontend Architecture](frontend-architecture.md) — Next.js App Router, server components, feature folders, data fetching, performance budget
- [System Design](system-design.md) — how parts connect, main flows, what breaks and how we behave
- [Deployment Platform](deployment-platform.md) — one Hetzner VPS with Docker Compose, Caddy and Cloudflare. Replaces the AWS plan
- [Design System](design-system.md) — Tailwind v4 tokens with shadcn/ui, editorial look, component list
- [Infrastructure & Tooling](infrastructure.md) — GitHub, Actions, GHCR, Terraform, secrets, monitoring, accounts

## Scope

| Area | v1 | Later |
|---|---|---|
| Catalog | 6 product types, filters (metal, проба, color, stone, size, collection, price, tags), chosen filter pages | 360° video, reviews, AI similar search |
| Personalization | engraving with live preview, made-to-order days, custom order form | — |
| Buying | cart and checkout, guest orders, **one-click buy**, gift wrap, gift cards | gift hint, installments, pickup today, loyalty club, repair status |
| Payments | Stripe, LiqPay, self-custody crypto on Base Sepolia and Sui testnet (planned), cash on delivery inside Ukraine | розтермінування |
| Shipping | Nova Poshta, Укрпошта, EasyPost for other countries (prepaid only) | boutique pickup |
| Locales | `uk`, `en` | — |
| Offline | boutique pages and appointments behind `NEXT_PUBLIC_HAS_BOUTIQUE` | stock per store |

## Conventions

- Base currency is **UAH**, stored as integer kopiyky. USD and EUR are shown using an NBU rate cached for one hour.
- Order numbers look like `AM-YYYY-NNNN`. Артикул (SKU) is part of the product URL.
- Content, money, stock and orders all live in one PostgreSQL, in separate schemas per context. They join on `sku`. There is no hosted CMS: `/admin` is our editor, photos are in Cloudflare R2.
- Payment is confirmed only by verified webhooks, never by a browser redirect.

## Older specs

`docs/superpowers/specs/` holds the earlier design, written before the pivot to jewelry, plus the CMS and catalog spec. In the 2026-04-10 spec, the product model and the AWS section are replaced by [Catalog Data Model](catalog-data-model.md) and [Deployment Platform](deployment-platform.md). The 2026-04-16 CMS spec and plan are deleted: the hosted CMS is gone. Their replacements are `specs/2026-08-19-own-cms-catalog-design.md` and `plans/2026-08-19-01-own-cms-catalog.md` — we build the editor ourselves.
