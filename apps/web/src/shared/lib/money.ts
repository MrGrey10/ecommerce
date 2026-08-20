import type { Locale } from '@art-mento/shared-types';

const LOCALE_TAG: Record<Locale, string> = { uk: 'uk-UA', en: 'en-US' };

export const formatUah = (kopiyky: number, locale: Locale): string => {
  const hryvnia = kopiyky / 100;
  const hasKopiyky = kopiyky % 100 !== 0;

  return new Intl.NumberFormat(LOCALE_TAG[locale], {
    style: 'currency',
    currency: 'UAH',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: hasKopiyky ? 2 : 0,
    maximumFractionDigits: hasKopiyky ? 2 : 0,
  }).format(hryvnia);
};

export const discountPercent = (priceUah: number, compareAtPriceUah?: number | null): number | null => {
  if (!compareAtPriceUah || compareAtPriceUah <= priceUah) {
    return null;
  }

  return Math.floor(((compareAtPriceUah - priceUah) / compareAtPriceUah) * 100);
};
