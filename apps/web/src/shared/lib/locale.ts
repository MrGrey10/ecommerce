import { notFound } from 'next/navigation';
import type { Locale } from '@art-mento/shared-types';
import { routing } from '@/i18n/routing';

export const isLocale = (value: string): value is Locale =>
  (routing.locales as readonly string[]).includes(value);

export const asLocale = (value: string): Locale => {
  if (!isLocale(value)) {
    notFound();
  }

  return value;
};

export const localeOf = (value: string): Locale =>
  isLocale(value) ? value : routing.defaultLocale;
