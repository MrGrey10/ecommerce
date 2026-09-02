import type { ReactNode } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Locale } from '@art-mento/shared-types';
import { localeHref } from '@/shared/config/navigation';
import { CategoryMenu } from './category-menu';
import { Container } from './container';
import { LocaleSwitch } from './locale-switch';
import { MobileNav } from './mobile-nav';

export function SiteHeader({ locale, cart }: { locale: Locale; cart: ReactNode }) {
  const t = useTranslations();

  return (
    <header className="sticky top-0 z-40 border-b border-ink-300/40 bg-paper">
      <Container className="flex h-16 items-center justify-between gap-6 md:h-20">
        <div className="flex items-center gap-4 md:gap-10">
          <div className="md:hidden">
            <MobileNav locale={locale} />
          </div>

          <Link
            href={localeHref(locale, '/')}
            className="font-display text-2xl leading-none tracking-tight"
          >
            {t('nav.brand')}
          </Link>

          <div className="hidden md:block">
            <CategoryMenu locale={locale} />
          </div>
        </div>

        <div className="flex items-center gap-6">
          <LocaleSwitch locale={locale} />
          {cart}
        </div>
      </Container>
    </header>
  );
}
