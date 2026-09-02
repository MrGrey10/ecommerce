'use client';

import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { Locale, ProductListItem } from '@art-mento/shared-types';
import { ProductCard } from './product-card';

export function ProductGrid({
  products,
  locale,
}: {
  products: ProductListItem[];
  locale: Locale;
}) {
  const t = useTranslations();
  const params = useSearchParams();
  const type = params.get('type');
  const tag = params.get('tag');

  const shown = products.filter(
    (product) =>
      (!type || product.type === type) && (!tag || product.tags.includes(tag)),
  );

  return (
    <>
      <p className="type-micro mt-6 text-ink-600">{t('shop.count', { count: shown.length })}</p>

      {shown.length === 0 ? (
        <p className="mt-16 text-ink-600">{t('shop.empty')}</p>
      ) : (
        <div className="mt-14 grid grid-cols-2 gap-x-6 gap-y-14 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((product) => (
            <ProductCard key={product.id} product={product} locale={locale} />
          ))}
        </div>
      )}
    </>
  );
}
