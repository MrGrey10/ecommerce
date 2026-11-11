'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import {
  CART_MAX_QUANTITY,
  ROOT_FIELD,
  cartQuantitySchema,
  issuesOf,
  type CartLineView,
  type FieldIssue,
} from '@art-mento/shared-types';
import { cdnUrl } from '@/shared/lib/cdn';
import { localeOf } from '@/shared/lib/locale';
import { pickLocalized } from '@/shared/lib/localized';
import { formatUah } from '@/shared/lib/money';
import { numberFromInput } from '@/shared/lib/numeric';
import { messageKeyOf } from '@/shared/lib/validation-message';

const COLOR_KEY = {
  white: 'spec.colorWhite',
  yellow: 'spec.colorYellow',
  red: 'spec.colorRed',
} as const;

interface Props {
  line: CartLineView;
  busy: boolean;
  onSetQuantity: (sku: string, quantity: number) => void;
  onRemove: (sku: string) => void;
}

export function CartLine({ line, busy, onSetQuantity, onRemove }: Props) {
  const t = useTranslations();
  const locale = localeOf(useLocale());
  const name = pickLocalized(line.name, locale);
  const quantityId = `cart-quantity-${line.sku}`;
  const [draft, setDraft] = useState(String(line.quantity));
  const [pricedQuantity, setPricedQuantity] = useState(line.quantity);
  const [quantityError, setQuantityError] = useState<string | null>(null);

  if (pricedQuantity !== line.quantity) {
    setPricedQuantity(line.quantity);
    setDraft(String(line.quantity));
    setQuantityError(null);
  }

  const stockNote =
    line.available === 0
      ? t('product.outOfStock')
      : t('cart.insufficient', { count: line.available });

  const notes = [
    line.priceChanged && t('cart.priceChanged'),
    line.availability === 'insufficient' && stockNote,
    line.availability === 'unavailable' && t('cart.gone'),
  ];

  const refuse = (issue: FieldIssue) => {
    const { key, params } = messageKeyOf('quantity', issue);
    setQuantityError(t(key, params));
  };

  const commitQuantity = () => {
    const quantity = numberFromInput(draft);
    const issue = issuesOf(cartQuantitySchema, quantity)[ROOT_FIELD];

    if (quantity === undefined || issue) {
      refuse(issue ?? { code: 'invalid_type', message: 'not a number', params: {} });

      return;
    }

    setQuantityError(null);

    if (quantity !== line.quantity) {
      onSetQuantity(line.sku, quantity);
    }
  };

  return (
    <li className="flex gap-4 border-b border-ink-300/40 py-6">
      <div className="relative aspect-[3/4] w-20 shrink-0 overflow-hidden rounded-sm bg-sand-100">
        {line.image ? (
          <Image
            src={cdnUrl(line.image.key)}
            alt={pickLocalized(line.image.alt, locale) || name}
            fill
            sizes="80px"
            className="object-cover"
            {...(line.image.lqip
              ? { placeholder: 'blur' as const, blurDataURL: line.image.lqip }
              : {})}
          />
        ) : null}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-baseline justify-between gap-4">
          <Link
            href={`/${locale}/product/${line.slug}/${line.sku}`}
            className="font-display text-xl leading-tight hover:text-gold-500"
          >
            {name}
          </Link>
          <p className="type-price shrink-0">{formatUah(line.lineTotalUah, locale)}</p>
        </div>

        <p className="type-micro text-ink-600">
          {t(COLOR_KEY[line.metalColor])}
          {line.size ? ` · ${t('product.size')} ${line.size}` : ''}
        </p>

        {notes.map((note) =>
          note ? (
            <p key={note} className="text-sm text-gold-500">
              {note}
            </p>
          ) : null,
        )}

        <div className="mt-1 flex items-center gap-5">
          <label htmlFor={quantityId} className="sr-only">
            {t('cart.quantity')}
          </label>
          <input
            id={quantityId}
            type="number"
            inputMode="numeric"
            min={1}
            max={CART_MAX_QUANTITY}
            value={draft}
            disabled={busy}
            aria-invalid={quantityError ? 'true' : undefined}
            aria-describedby={quantityError ? `${quantityId}-error` : undefined}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commitQuantity}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur();
              }
            }}
            className="type-price w-16 rounded-sm border border-ink-300 bg-paper px-2 py-1 text-center text-sm disabled:text-ink-300"
          />
          <button
            type="button"
            onClick={() => onRemove(line.sku)}
            aria-label={`${t('cart.remove')} — ${name}`}
            className="type-micro text-ink-600 hover:text-gold-500"
          >
            {t('cart.remove')}
          </button>
        </div>
        {quantityError ? (
          <p id={`${quantityId}-error`} role="alert" className="text-sm text-sale">
            {quantityError}
          </p>
        ) : null}
      </div>
    </li>
  );
}
