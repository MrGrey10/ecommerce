import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import type { Locale } from '@art-mento/shared-types';
import { SiteFooter } from './site-footer';
import { SiteHeader } from './site-header';
import { TrustRow } from './trust-row';

interface Props {
  locale: Locale;
  cart: ReactNode;
  children: ReactNode;
}

export function SiteChrome({ locale, cart, children }: Props) {
  const t = useTranslations();

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#content"
        className="type-micro sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-sm focus:bg-ink-900 focus:px-4 focus:py-2 focus:text-paper"
      >
        {t('nav.skipToContent')}
      </a>

      <SiteHeader locale={locale} cart={cart} />

      <div id="content" className="flex-1">
        {children}
      </div>

      <TrustRow />
      <SiteFooter locale={locale} />
    </div>
  );
}
