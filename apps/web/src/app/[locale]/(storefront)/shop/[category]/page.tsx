import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { productTypeSchema } from '@art-mento/shared-types';
import { routing } from '@/i18n/routing';
import { asLocale } from '@/shared/lib/locale';
import { listProducts } from '@/shared/api/content';
import { CATEGORY_SLUG, typeOfCategory } from '@/shared/config/navigation';
import { Breadcrumbs } from '@/shared/ui/breadcrumbs';
import { Container } from '@/shared/ui/container';
import { CatalogView } from '@/features/catalog/ui/catalog-view';

export const revalidate = 3600;

type Params = Promise<{ locale: string; category: string }>;

export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    productTypeSchema.options.map((type) => ({ locale, category: CATEGORY_SLUG[type] })),
  );
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale: requested, category } = await params;
  const locale = asLocale(requested);
  const type = typeOfCategory(category);

  if (!type) {
    return {};
  }

  const t = await getTranslations({ locale });
  const title = t(`menu.type.${type}`);

  return {
    title,
    description: t('shop.intro'),
    alternates: {
      canonical: `/${locale}/shop/${category}`,
      languages: {
        uk: `/uk/shop/${category}`,
        en: `/en/shop/${category}`,
        'x-default': `/uk/shop/${category}`,
      },
    },
  };
}

export default async function CategoryPage({ params }: { params: Params }) {
  const { locale: requested, category } = await params;
  const locale = asLocale(requested);
  setRequestLocale(locale);

  const type = typeOfCategory(category);

  if (!type) {
    notFound();
  }

  const t = await getTranslations();
  const products = (await listProducts()).filter((product) => product.type === type);
  const title = t(`menu.type.${type}`);

  return (
    <Container as="main" className="py-16">
      <Breadcrumbs
        locale={locale}
        items={[
          { label: t('nav.catalog'), href: '/shop' },
          { label: title, href: `/shop/${category}` },
        ]}
      />

      <header className="mt-8 max-w-2xl">
        <h1 className="font-display text-4xl leading-tight">{title}</h1>
        <p className="mt-4 text-ink-600">{t('shop.intro')}</p>
      </header>

      <Suspense>
        <CatalogView products={products} locale={locale} hiddenFacets={['type']} />
      </Suspense>
    </Container>
  );
}
