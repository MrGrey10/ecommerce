'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import type { CartView } from '@art-mento/shared-types';
import { localeOf } from '@/shared/lib/locale';
import { formatUah } from '@/shared/lib/money';
import type { CartStatus } from '../model/store';
import { CartLine } from './cart-line';

interface Props {
  view: CartView;
  status: CartStatus;
  onSetQuantity: (sku: string, quantity: number) => void;
  onRemove: (sku: string) => void;
}

export function CartDrawer({ view, status, onSetQuantity, onRemove }: Props) {
  const t = useTranslations();
  const locale = localeOf(useLocale());

  return (
    <section aria-busy={status === 'loading'}>
      <h1 className="font-display text-3xl leading-tight">{t('cart.title')}</h1>

      {status === 'unavailable' ? (
        <p
          role="status"
          className="mt-5 rounded-sm border border-gold-500 bg-gold-100/40 px-4 py-3 text-sm"
        >
          {t('cart.unavailable')}
        </p>
      ) : null}

      {view.lines.length === 0 ? (
        <p className="mt-6 text-ink-600">{t('cart.empty')}</p>
      ) : (
        <>
          <ul className="mt-6 border-t border-ink-300/40">
            {view.lines.map((line) => (
              <CartLine
                key={line.sku}
                line={line}
                busy={status === 'loading'}
                onSetQuantity={onSetQuantity}
                onRemove={onRemove}
              />
            ))}
          </ul>

          <div className="mt-6 flex items-baseline justify-between gap-4">
            <span className="type-micro text-ink-600">{t('cart.subtotal')}</span>
            <span className="type-price text-2xl">{formatUah(view.subtotalUah, locale)}</span>
          </div>

          {view.checkoutReady ? (
            <Link
              href={`/${locale}/checkout`}
              className="mt-8 block w-full rounded-sm bg-ink-900 px-6 py-4 text-center text-sm text-paper transition-colors hover:bg-gold-500"
            >
              {t('cart.checkout')}
            </Link>
          ) : (
            <button
              type="button"
              disabled
              className="mt-8 w-full cursor-not-allowed rounded-sm bg-ink-300 px-6 py-4 text-sm text-paper"
            >
              {t('cart.checkout')}
            </button>
          )}
        </>
      )}
    </section>
  );
}
