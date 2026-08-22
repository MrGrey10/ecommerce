import { setRequestLocale } from 'next-intl/server';
import { asLocale } from '@/shared/lib/locale';
import { SiteChrome } from '@/shared/ui/site-chrome';
import { CartCount } from '@/features/cart/ui/cart-count';

export default async function StorefrontLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const locale = asLocale((await params).locale);
  setRequestLocale(locale);

  return (
    <SiteChrome locale={locale} cart={<CartCount />}>
      {children}
    </SiteChrome>
  );
}
