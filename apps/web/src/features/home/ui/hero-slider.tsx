'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import type { Locale, ProductListItem } from '@art-mento/shared-types';
import { localeHref } from '@/shared/config/navigation';
import { pickLocalized } from '@/shared/lib/localized';
import { cdnUrl } from '@/shared/lib/cdn';
import { Container } from '@/shared/ui/container';
import {
  Carousel,
  CarouselDots,
  CarouselSlide,
  CarouselViewport,
} from '@/shared/ui/carousel';

export function HeroSlider({ slides, locale }: { slides: ProductListItem[]; locale: Locale }) {
  const t = useTranslations();

  return (
    <section className="border-b border-ink-300/40 bg-paper">
      <Container className="grid items-center gap-12 py-16 lg:grid-cols-2 lg:gap-20 lg:py-24">
        <div className="max-w-xl">
          <p className="type-micro text-gold-500">{t('home.heroKicker')}</p>
          <h1 className="mt-6 font-display text-5xl leading-[1.05] lg:text-6xl">
            {t('home.heroTitle')}
          </h1>
          <p className="mt-6 text-ink-600">{t('home.heroText')}</p>
          <Link
            href={localeHref(locale, '/shop')}
            className="type-micro mt-10 inline-flex items-center gap-2 border-b border-ink-900 pb-2 transition-colors hover:border-gold-500 hover:text-gold-500"
          >
            {t('home.heroCta')}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>

        {slides.length > 0 ? (
          <Carousel options={{ loop: true }}>
            <CarouselViewport>
              {slides.map((product, index) => (
                <CarouselSlide key={product.id}>
                  <Link
                    href={localeHref(locale, `/product/${product.slug}/${product.defaultSku}`)}
                    className="group block"
                  >
                    <span className="relative block aspect-[4/5] overflow-hidden rounded-sm bg-sand-100">
                      {product.card ? (
                        <Image
                          src={cdnUrl(product.card.key)}
                          alt={pickLocalized(product.card.alt, locale)}
                          fill
                          sizes="(min-width: 1024px) 50vw, 100vw"
                          className="object-cover transition-transform duration-700 group-hover:scale-[1.02]"
                          priority={index === 0}
                          {...(product.card.lqip
                            ? { placeholder: 'blur' as const, blurDataURL: product.card.lqip }
                            : {})}
                        />
                      ) : null}
                    </span>
                    <span className="type-micro mt-4 block text-ink-600">
                      {pickLocalized(product.name, locale)}
                    </span>
                  </Link>
                </CarouselSlide>
              ))}
            </CarouselViewport>

            <CarouselDots
              className="mt-6"
              label={(index) => t('gallery.slide', { index: index + 1 })}
            />
          </Carousel>
        ) : null}
      </Container>
    </section>
  );
}
