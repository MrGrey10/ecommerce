import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { Locale } from '@art-mento/shared-types';
import { asLocale } from '@/shared/lib/locale';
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
  const t = await getTranslations('nav');
  const other: Locale = locale === 'uk' ? 'en' : 'uk';

  return (
    <div className="min-h-screen">
      <header className="border-b border-ink-300/40 bg-paper">
        <div className="mx-auto flex max-w-[1280px] items-baseline justify-between px-6 py-5">
          <Link href={`/${locale}`} className="font-display text-2xl tracking-tight">
            {t('brand')}
          </Link>
          <nav className="flex items-baseline gap-8">
            <Link href={`/${locale}/shop`} className="type-micro hover:text-gold-500">
              {t('shop')}
            </Link>
            <CartCount />
            <Link href={`/${other}/shop`} className="type-micro text-ink-600 hover:text-gold-500">
              {other}
            </Link>
          </nav>
        </div>
      </header>
      {children}
      <footer className="mt-24 border-t border-ink-300/40 bg-paper">
        <div className="mx-auto max-w-[1280px] px-6 py-10">
          <p className="type-micro text-ink-600">{t('brand')} · Київ</p>
        </div>
      </footer>
    </div>
  );
}
