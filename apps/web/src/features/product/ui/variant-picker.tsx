'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { Locale } from '@art-mento/shared-types';
import type { Availability, ProductVariant } from '@/shared/api/content.types';
import { formatUah } from '@/shared/lib/money';
import { isSoldOut, stockLabelFor, type StockState } from '../model/stock';

const COLOR_KEY = { white: 'colorWhite', yellow: 'colorYellow', red: 'colorRed' } as const;

interface Props {
  slug: string;
  locale: Locale;
  variants: ProductVariant[];
  selectedSku: string;
  madeToOrderDays?: number | null;
}

export function VariantPicker({ slug, locale, variants, selectedSku, madeToOrderDays }: Props) {
  const t = useTranslations('product');
  const tSpec = useTranslations('spec');
  const router = useRouter();
  const [stock, setStock] = useState<StockState>(null);

  const selected = variants.find((variant) => variant.sku === selectedSku) ?? variants[0];
  const colors = useMemo(
    () => [...new Set(variants.map((variant) => variant.metalColor))],
    [variants],
  );
  const sizes = useMemo(
    () => variants.filter((variant) => variant.metalColor === selected.metalColor),
    [variants, selected.metalColor],
  );

  useEffect(() => {
    const controller = new AbortController();
    const skus = variants.map((variant) => variant.sku).join(',');

    fetch(`/api/availability?skus=${encodeURIComponent(skus)}`, { signal: controller.signal })
      .then<StockState>((response) =>
        response.ok ? (response.json() as Promise<Availability[]>) : 'unknown',
      )
      .then(setStock)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setStock('unknown');
        }

        return error;
      });

    return () => controller.abort();
  }, [variants]);

  const soldOut = (sku: string) => isSoldOut(stock, sku);

  const go = (sku: string) => router.push(`/${locale}/product/${slug}/${sku}`, { scroll: false });

  const label = stockLabelFor({
    stock,
    sku: selected.sku,
    madeToOrderDays,
  });
  const available = Array.isArray(stock)
    ? stock.find((entry) => entry.sku === selected.sku)?.available
    : undefined;

  return (
    <div className="mt-8 space-y-8">
      {colors.length > 1 ? (
        <fieldset>
          <legend className="type-micro text-ink-600">{t('metalColor')}</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {colors.map((color) => {
              const target = variants.find((variant) => variant.metalColor === color);
              const active = color === selected.metalColor;

              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => target && go(target.sku)}
                  aria-pressed={active}
                  className={`rounded-sm border px-4 py-2 text-sm transition-colors ${
                    active ? 'border-ink-900 bg-ink-900 text-paper' : 'border-ink-300 hover:border-ink-900'
                  }`}
                >
                  {tSpec(COLOR_KEY[color])}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      {sizes.length > 1 || sizes[0]?.size ? (
        <fieldset>
          <legend className="type-micro text-ink-600">{t('size')}</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {sizes.map((variant) => {
              const active = variant.sku === selected.sku;
              const unavailable = soldOut(variant.sku);

              return (
                <button
                  key={variant.sku}
                  type="button"
                  onClick={() => go(variant.sku)}
                  disabled={unavailable}
                  aria-pressed={active}
                  title={unavailable ? t('outOfStock') : undefined}
                  className={`type-price min-w-14 rounded-sm border px-3 py-2 text-sm transition-colors ${
                    active
                      ? 'border-ink-900 bg-ink-900 text-paper'
                      : unavailable
                        ? 'border-ink-300 text-ink-300 line-through'
                        : 'border-ink-300 hover:border-ink-900'
                  }`}
                >
                  {variant.size ?? '—'}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <p className="type-micro" aria-live="polite">
        {label === 'checking' ? (
          <span className="text-ink-600">{t('checkingStock')}</span>
        ) : label === 'unknown' ? (
          <span className="text-ink-600">{t('stockUnknown')}</span>
        ) : label === 'madeToOrder' ? (
          <span className="text-ink-600">{t('madeToOrder', { days: madeToOrderDays ?? 0 })}</span>
        ) : label === 'outOfStock' ? (
          <span className="text-sale">{t('outOfStock')}</span>
        ) : label === 'lowStock' ? (
          <span className="text-gold-500">{t('lowStock', { count: available ?? 0 })}</span>
        ) : (
          <span className="text-success">{t('inStock')}</span>
        )}
      </p>

      <p className="type-price text-2xl">{formatUah(selected.priceUah, locale)}</p>

      <div className="space-y-3">
        <button
          type="button"
          disabled
          className="w-full cursor-not-allowed rounded-sm border border-gold-500 bg-gold-100/40 px-6 py-4 text-sm text-ink-600"
        >
          {t('addToCart')}
        </button>
        <p className="type-micro text-ink-600">{t('comingSoon')}</p>
      </div>
    </div>
  );
}
