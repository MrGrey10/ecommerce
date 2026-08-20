import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { asLocale } from '@/shared/lib/locale';
import { listProducts } from '@/shared/api/content';
import { ProductCard } from '@/features/catalog/ui/product-card';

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
    <main className="mx-auto max-w-[1280px] px-6 py-16">
      <header className="max-w-2xl">
        <h1 className="font-display text-4xl leading-tight">{t('title')}</h1>
        <p className="mt-4 text-ink-600">{t('intro')}</p>
        <p className="mt-6 type-micro text-ink-600">{t('count', { count: products.length })}</p>
      </header>

      {products.length === 0 ? (
        <p className="mt-16 text-ink-600">{t('empty')}</p>
      ) : (
        <div className="mt-14 grid grid-cols-2 gap-x-6 gap-y-14 sm:grid-cols-3 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} locale={locale} />
          ))}
        </div>
      )}
    </main>
  );
}
