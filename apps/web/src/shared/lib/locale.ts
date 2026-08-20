import { notFound } from 'next/navigation';
import type { Locale } from '@art-mento/shared-types';
import { routing } from '@/i18n/routing';

export const asLocale = (value: string): Locale => {
  if (!(routing.locales as readonly string[]).includes(value)) {
    notFound();
  }

  return value as Locale;
};
