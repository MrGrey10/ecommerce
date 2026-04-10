import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['uk', 'en'] as const,
  defaultLocale: 'uk',
});
