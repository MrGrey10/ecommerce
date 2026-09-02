import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { asLocale } from '@/shared/lib/locale';
import { listProducts } from '@/shared/api/content';
import { Breadcrumbs } from '@/shared/ui/breadcrumbs';
import { Container } from '@/shared/ui/container';
import { ProductGrid } from '@/features/catalog/ui/product-grid';

export const revalidate = 3600;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const locale = asLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'shop' });

  return {
    title: t('title'),
    description: t('intro'),
    alternates: {
      canonical: `/${locale}/shop`,
      languages: { uk: '/uk/shop', en: '/en/shop', 'x-default': '/uk/shop' },
    },
  };
}

export default async function ShopPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = asLocale((await params).locale);
  setRequestLocale(locale);

  const t = await getTranslations('shop');
  const products = await listProducts();

  return (
    <Container as="main" className="py-16">
      <Breadcrumbs locale={locale} items={[{ label: t('title'), href: '/shop' }]} />

      <header className="mt-8 max-w-2xl">
        <h1 className="font-display text-4xl leading-tight">{t('title')}</h1>
        <p className="mt-4 text-ink-600">{t('intro')}</p>
      </header>

      <Suspense>
        <ProductGrid products={products} locale={locale} />
      </Suspense>
    </Container>
  );
}
