import { notFound } from 'next/navigation';
import type { Locale } from '@art-mento/shared-types';
import { routing } from '@/i18n/routing';

export const asLocale = (value: string): Locale => {
  if (!(routing.locales as readonly string[]).includes(value)) {
    notFound();
  }

  return value as Locale;
};

export const localeOf = (value: string): Locale =>
  (routing.locales as readonly string[]).includes(value) ? (value as Locale) : routing.defaultLocale;
