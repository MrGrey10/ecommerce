import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { asLocale } from '@/shared/lib/locale';
import { getPreviewProduct, getProduct, listProducts } from '@/shared/api/content';
import { pickLocalized } from '@/shared/lib/localized';
import { discountPercent, formatUah } from '@/shared/lib/money';
import { breadcrumbJsonLd, jsonLdScript, productJsonLd } from '@/shared/lib/jsonld';
import { RichText } from '@/shared/richtext/serializer';
import { Badge } from '@/shared/ui/badge';
import { Gallery } from '@/features/product/ui/gallery';
import { SpecTable } from '@/features/product/ui/spec-table';
import { VariantPicker } from '@/features/product/ui/variant-picker';
import { PreviewBar } from '@/features/product/ui/preview-bar';
import { AddToCart } from '@/features/cart/ui/add-to-cart';

export const revalidate = 3600;

type Params = { locale: string; slug: string; sku: string };

export async function generateStaticParams() {
  const products = await listProducts();

  return routing.locales.flatMap((locale) =>
    products.map((product) => ({ locale, slug: product.slug, sku: product.defaultSku })),
  );
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { locale: rawLocale, slug, sku } = await params;
  const locale = asLocale(rawLocale);
  const draft = await getPreviewProduct(slug);
  const product = draft ?? (await getProduct(slug));

  if (!product) {
    return {};
  }

  if (draft) {
    return {
      title: pickLocalized(product.name, locale),
      robots: { index: false, follow: false },
    };
  }

  const name = pickLocalized(product.name, locale);
  const path = `/${locale}/product/${slug}/${sku}`;

  return {
    title: pickLocalized(product.seo?.title, locale) || name,
    description: pickLocalized(product.seo?.description, locale) || undefined,
    alternates: {
      canonical: path,
      languages: {
        uk: `/uk/product/${slug}/${sku}`,
        en: `/en/product/${slug}/${sku}`,
        'x-default': `/uk/product/${slug}/${sku}`,
      },
    },
  };
}

export default async function ProductPage({ params }: { params: Promise<Params> }) {
  const { locale: rawLocale, slug, sku } = await params;
  const locale = asLocale(rawLocale);
  setRequestLocale(locale);

  const draft = await getPreviewProduct(slug);
  const product = draft ?? (await getProduct(slug));

  if (!product) {
    notFound();
  }

  const variant =
    product.variants.find((candidate) => candidate.sku === sku) ??
    (draft ? product.variants[0] : undefined);

  if (!variant) {
    notFound();
  }

  const t = await getTranslations();
  const name = pickLocalized(product.name, locale);
  const discount = discountPercent(variant.priceUah, variant.compareAtPriceUah);
  const productUrl = `/${locale}/product/${slug}/${sku}`;
  const description = product.description?.[locale];
  const careNotes = product.careNotes?.[locale];
  const aboutCollection = product.aboutCollection?.[locale];

  return (
    <>
      {draft ? (
        <PreviewBar returnTo={`/${locale}/product/${slug}/${sku}`} status={draft.status} />
      ) : null}
      <main className="mx-auto max-w-[1280px] px-6 py-10">
      <nav className="type-micro text-ink-600">
        <Link href={`/${locale}/shop`} className="hover:text-gold-500">
          {t('product.backToShop')}
        </Link>
        <span className="mx-2 text-ink-300" aria-hidden="true">
          /
        </span>
        <span>{name}</span>
      </nav>

      <div className="mt-8 grid gap-12 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-16">
        <Gallery images={product.images} locale={locale} name={name} />

        <div className="lg:sticky lg:top-10 lg:self-start">
          <h1 className="font-display text-4xl leading-tight">{name}</h1>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {discount ? <Badge tone="sale">{t('badge.sale', { percent: discount })}</Badge> : null}
            {variant.compareAtPriceUah ? (
              <span className="type-price text-sm text-ink-600 line-through">
                {formatUah(variant.compareAtPriceUah, locale)}
              </span>
            ) : null}
            {product.engraving?.enabled ? (
              <Badge tone="gold">
                {t('product.engravable', { maxChars: product.engraving.maxChars })}
              </Badge>
            ) : null}
          </div>

          <VariantPicker
            slug={slug}
            locale={locale}
            variants={product.variants}
            selectedSku={variant.sku}
            madeToOrderDays={product.madeToOrderDays}
            action={<AddToCart sku={variant.sku} />}
          />

          {description ? (
            <div className="mt-10 space-y-4 text-ink-600">
              <RichText doc={description} />
            </div>
          ) : null}

          <SpecTable product={product} variant={variant} locale={locale} />

          {careNotes ? (
            <section className="mt-12">
              <h2 className="font-display text-2xl">{t('product.care')}</h2>
              <div className="mt-3 space-y-3 text-sm text-ink-600">
                <RichText doc={careNotes} />
              </div>
            </section>
          ) : null}

          {aboutCollection ? (
            <section className="mt-12">
              <h2 className="font-display text-2xl">{t('product.collectionStory')}</h2>
              <div className="mt-3 space-y-3 text-sm text-ink-600">
                <RichText doc={aboutCollection} />
              </div>
            </section>
          ) : null}
        </div>
      </div>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(
            productJsonLd({ product, variant, locale, name, url: productUrl }),
          ),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(
            breadcrumbJsonLd({
              locale,
              shopUrl: `/${locale}/shop`,
              productUrl,
              shopLabel: t('nav.shop'),
              name,
            }),
          ),
        }}
      />
      </main>
    </>
  );
}
