import { useTranslations } from 'next-intl';
import type { Locale, OrderView } from '@art-mento/shared-types';
import { OrderSummary } from './order-summary';

interface Props {
  order: OrderView;
  locale: Locale;
}

const STATUS_KEY: Record<string, string> = {
  pending: 'checkout.awaitingPayment',
  cancelled: 'checkout.cancelled',
};

export function OrderConfirmation({ order, locale }: Props) {
  const t = useTranslations();

  return (
    <section>
      <h1 className="font-display text-3xl leading-tight">
        {t('checkout.orderNumber')} {order.orderNumber}
      </h1>

      <p className="mt-3 text-sm text-ink-600">
        {t(STATUS_KEY[order.status] ?? 'checkout.thanks')}
      </p>

      <div className="mt-8">
        <OrderSummary
          lines={order.lines}
          subtotalUah={order.subtotalUah}
          shippingUah={order.shippingUah}
          totalUah={order.totalUah}
          locale={locale}
        />
      </div>
    </section>
  );
}
