'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { localeOf } from '@/shared/lib/locale';
import { useCart } from '../model/store';

export function CartCount() {
  const t = useTranslations();
  const locale = localeOf(useLocale());
  const itemCount = useCart((state) => state.view.itemCount);
  const load = useCart((state) => state.load);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Link href={`/${locale}/cart`} className="type-micro hover:text-gold-500">
      {t('cart.title')}
      {itemCount > 0 ? (
        <span className="type-price ml-2 rounded-sm bg-ink-900 px-1.5 py-0.5 text-paper">
          {itemCount}
        </span>
      ) : null}
    </Link>
  );
}
