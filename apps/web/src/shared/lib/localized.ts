import type { Locale, LocalizedString } from '@art-mento/shared-types';

export const pickLocalized = (
  value: LocalizedString | null | undefined,
  locale: Locale,
): string => {
  if (!value) {
    return '';
  }

  const other: Locale = locale === 'uk' ? 'en' : 'uk';

  return value[locale] || value[other] || '';
};
