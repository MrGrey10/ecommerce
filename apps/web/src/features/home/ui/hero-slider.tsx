'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Locale } from '@art-mento/shared-types';
import { HERO_HOLD_MS, heroCopyKey, type HeroSlide } from '@/shared/config/hero';
import { localeHref } from '@/shared/config/navigation';
import { usePrefersReducedMotion } from '@/shared/lib/reduced-motion';
import { cn } from '@/shared/lib/cn';
import { Container } from '@/shared/ui/container';

export function HeroSlider({ slides, locale }: { slides: HeroSlide[]; locale: Locale }) {
  const t = useTranslations();
  const reducedMotion = usePrefersReducedMotion();
  const [active, setActive] = useState(0);

  const go = useCallback(
    (index: number) => setActive((index + slides.length) % slides.length),
    [slides.length],
  );

  useEffect(() => {
    if (reducedMotion || slides.length < 2) {
      return;
    }

    const timer = window.setInterval(
      () => setActive((current) => (current + 1) % slides.length),
      HERO_HOLD_MS,
    );

    return () => window.clearInterval(timer);
  }, [reducedMotion, slides.length]);

  if (slides.length === 0) {
    return null;
  }

  const current = slides[active];

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t('home.heroTitle')}
      className="relative h-[70vh] min-h-[420px] w-full overflow-hidden bg-ink-900 lg:h-[85vh]"
    >
      {slides.map((slide, index) => (
        <div
          key={slide.id}
          aria-hidden={index !== active}
          className={cn(
            'absolute inset-0 transition-opacity duration-700',
            index === active ? 'opacity-100' : 'opacity-0',
          )}
        >
          {slide.media.kind === 'video' && !reducedMotion ? (
            <video
              src={slide.media.src}
              poster={slide.media.poster}
              autoPlay={index === active}
              muted
              loop
              playsInline
              className="size-full object-cover"
            />
          ) : (
            <Image
              src={slide.media.kind === 'video' ? (slide.media.poster ?? '') : slide.media.src}
              alt=""
              fill
              sizes="100vw"
              priority={index === 0}
              className="object-cover"
            />
          )}
        </div>
      ))}

      <div className="absolute inset-0 bg-gradient-to-t from-ink-900/70 via-ink-900/20 to-transparent" />

      <Container className="relative flex h-full flex-col justify-end pb-16 lg:pb-24">
        <p className="type-micro text-paper/80">{t(heroCopyKey(current, 'kicker'))}</p>
        <h1 className="mt-4 max-w-3xl font-display text-4xl leading-[1.05] text-paper sm:text-5xl lg:text-6xl">
          {t(heroCopyKey(current, 'headline'))}
        </h1>
        <Link
          href={localeHref(locale, current.ctaHref)}
          className="type-micro mt-8 inline-flex w-fit items-center gap-2 border-b border-paper pb-2 text-paper transition-colors hover:border-gold-500 hover:text-gold-500"
        >
          {t(heroCopyKey(current, 'cta'))}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </Container>

      {slides.length > 1 ? (
        <>
          <button
            type="button"
            aria-label={t('home.heroPrevious')}
            onClick={() => go(active - 1)}
            className="absolute top-1/2 left-4 flex size-11 -translate-y-1/2 items-center justify-center bg-ink-900/60 text-paper transition-colors hover:bg-ink-900 lg:left-8"
          >
            <ChevronLeft aria-hidden className="size-5" />
          </button>

          <button
            type="button"
            aria-label={t('home.heroNext')}
            onClick={() => go(active + 1)}
            className="absolute top-1/2 right-4 flex size-11 -translate-y-1/2 items-center justify-center bg-ink-900/60 text-paper transition-colors hover:bg-ink-900 lg:right-8"
          >
            <ChevronRight aria-hidden className="size-5" />
          </button>

          <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-2">
            {slides.map((slide, index) => (
              <button
                key={slide.id}
                type="button"
                aria-label={t('home.heroGoTo', { index: index + 1 })}
                aria-current={index === active}
                onClick={() => go(index)}
                className={cn(
                  'h-px w-10 transition-colors',
                  index === active ? 'bg-paper' : 'bg-paper/40',
                )}
              />
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
