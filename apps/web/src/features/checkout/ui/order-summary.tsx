import { useTranslations } from 'next-intl';
import type { Locale } from '@art-mento/shared-types';
import { pickLocalized } from '@/shared/lib/localized';
import { formatUah } from '@/shared/lib/money';

export interface SummaryLine {
  sku: string;
  name: { uk: string; en: string };
  quantity: number;
  lineTotalUah: number;
}

interface Props {
  lines: SummaryLine[];
  subtotalUah: number;
  shippingUah: number;
  totalUah: number;
  locale: Locale;
}

export function OrderSummary({ lines, subtotalUah, shippingUah, totalUah, locale }: Props) {
  const t = useTranslations();

  return (
    <div className="border-t border-ink-300/40 pt-5">
      <ul>
        {lines.map((line) => (
          <li key={line.sku} className="flex items-baseline justify-between gap-4 py-2 text-sm">
            <span>
              {pickLocalized(line.name, locale)} × {line.quantity}
            </span>
            <span className="type-price">{formatUah(line.lineTotalUah, locale)}</span>
          </li>
        ))}
      </ul>

      <dl className="mt-4 space-y-2 border-t border-ink-300/40 pt-4 text-sm">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="type-micro text-ink-600">{t('checkout.subtotal')}</dt>
          <dd className="type-price">{formatUah(subtotalUah, locale)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="type-micro text-ink-600">{t('checkout.shipping')}</dt>
          <dd className="type-price">{formatUah(shippingUah, locale)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="type-micro text-ink-600">{t('checkout.total')}</dt>
          <dd className="type-price text-2xl">{formatUah(totalUah, locale)}</dd>
        </div>
      </dl>
    </div>
  );
}
