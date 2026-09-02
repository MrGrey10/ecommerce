'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Locale, ProductListItem } from '@art-mento/shared-types';
import { localeHref } from '@/shared/config/navigation';
import {
  Carousel,
  CarouselNext,
  CarouselPrevious,
  CarouselSlide,
  CarouselViewport,
} from '@/shared/ui/carousel';
import { ProductCard } from './product-card';

export function ProductRail({
  products,
  locale,
  title,
  href,
}: {
  products: ProductListItem[];
  locale: Locale;
  title: string;
  href: string;
}) {
  const t = useTranslations();

  if (products.length === 0) {
    return null;
  }

  return (
    <Carousel options={{ align: 'start', containScroll: 'trimSnaps' }}>
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h2 className="font-display text-3xl leading-tight">{title}</h2>

        <div className="flex items-center gap-3">
          <Link
            href={localeHref(locale, href)}
            className="type-micro text-ink-600 transition-colors hover:text-gold-500"
          >
            {t('home.seeAll')}
          </Link>
          <CarouselPrevious label={t('rail.previous')} className="size-9" />
          <CarouselNext label={t('rail.next')} className="size-9" />
        </div>
      </div>

      <CarouselViewport className="mt-10 -mx-3">
        {products.map((product) => (
          <CarouselSlide
            key={product.id}
            className="basis-1/2 px-3 sm:basis-1/3 lg:basis-1/4"
          >
            <ProductCard product={product} locale={locale} headingLevel={3} />
          </CarouselSlide>
        ))}
      </CarouselViewport>
    </Carousel>
  );
}
