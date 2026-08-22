'use client';

import { useTranslations } from 'next-intl';
import { useCart } from '../model/store';

export function AddToCart({ sku }: { sku: string }) {
  const t = useTranslations();
  const add = useCart((state) => state.add);
  const status = useCart((state) => state.status);

  return (
    <button
      type="button"
      onClick={() => void add(sku, 1)}
      disabled={status === 'loading'}
      className="w-full rounded-sm bg-ink-900 px-6 py-4 text-sm text-paper transition-colors hover:bg-gold-500 disabled:cursor-not-allowed disabled:bg-ink-300"
    >
      {t('product.addToCart')}
    </button>
  );
}
