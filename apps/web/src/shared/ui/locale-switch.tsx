'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { Locale } from '@art-mento/shared-types';
import { routing } from '@/i18n/routing';

const otherLocale = (locale: Locale): Locale =>
  routing.locales.find((candidate) => candidate !== locale) ?? routing.defaultLocale;

const pathWithoutLocale = (pathname: string, locale: Locale): string => {
  const rest = pathname.startsWith(`/${locale}`) ? pathname.slice(locale.length + 1) : pathname;

  return rest === '/' ? '' : rest;
};

function SwitchLink({ locale, href }: { locale: Locale; href: string }) {
  const t = useTranslations();

  return (
    <Link
      href={href}
      hrefLang={locale}
      aria-label={`${t('nav.language')}: ${locale.toUpperCase()}`}
      className="type-micro text-ink-600 transition-colors hover:text-gold-500"
    >
      {locale.toUpperCase()}
    </Link>
  );
}

function PathOnlySwitch({ locale }: { locale: Locale }) {
  const target = otherLocale(locale);
  const rest = pathWithoutLocale(usePathname(), locale);

  return <SwitchLink locale={target} href={`/${target}${rest}`} />;
}

function PathAndQuerySwitch({ locale }: { locale: Locale }) {
  const target = otherLocale(locale);
  const rest = pathWithoutLocale(usePathname(), locale);
  const query = useSearchParams().toString();

  return <SwitchLink locale={target} href={`/${target}${rest}${query ? `?${query}` : ''}`} />;
}

export function LocaleSwitch({ locale }: { locale: Locale }) {
  return (
    <Suspense fallback={<PathOnlySwitch locale={locale} />}>
      <PathAndQuerySwitch locale={locale} />
    </Suspense>
  );
}
