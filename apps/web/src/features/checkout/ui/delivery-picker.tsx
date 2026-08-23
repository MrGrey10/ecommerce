'use client';

import { useTranslations } from 'next-intl';
import { DELIVERY_METHODS, type DeliveryMethod, type Locale } from '@art-mento/shared-types';
import { formatUah } from '@/shared/lib/money';

interface Props {
  value: DeliveryMethod;
  locale: Locale;
  onChange: (method: DeliveryMethod) => void;
}

const METHODS = Object.entries(DELIVERY_METHODS) as [
  DeliveryMethod,
  (typeof DELIVERY_METHODS)[DeliveryMethod],
][];

export function DeliveryPicker({ value, locale, onChange }: Props) {
  const t = useTranslations();

  return (
    <fieldset className="mt-6">
      <legend className="type-micro text-ink-600">{t('checkout.delivery')}</legend>

      <div className="mt-3 space-y-2">
        {METHODS.map(([method, { priceUah }]) => (
          <label
            key={method}
            className="flex cursor-pointer items-center justify-between gap-4 rounded-sm border border-ink-300/40 px-4 py-3 text-sm"
          >
            <span className="flex items-center gap-3">
              <input
                type="radio"
                name="deliveryMethod"
                value={method}
                checked={value === method}
                onChange={() => onChange(method)}
              />
              {t(`checkout.method.${method}`)}
            </span>
            <span className="type-price">{formatUah(priceUah, locale)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
