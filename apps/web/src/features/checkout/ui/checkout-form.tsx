'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  DELIVERY_METHODS,
  type CartView,
  type DeliveryMethod,
  type Locale,
} from '@art-mento/shared-types';
import { useCheckout } from '../model/store';
import { DeliveryPicker } from './delivery-picker';
import { OrderSummary } from './order-summary';

interface Props {
  cart: CartView;
  locale: Locale;
}

const FAILURE_KEY: Record<string, string> = {
  PRICE_CHANGED: 'checkout.priceChanged',
  STOCK_INSUFFICIENT: 'checkout.stockShort',
};

export function CheckoutForm({ cart, locale }: Props) {
  const t = useTranslations();
  const router = useRouter();
  const status = useCheckout((state) => state.status);
  const failure = useCheckout((state) => state.failure);
  const place = useCheckout((state) => state.place);

  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('nova-poshta-branch');

  const shippingUah = DELIVERY_METHODS[deliveryMethod].priceUah;
  const subtotalUah =
    failure?.actualTotalUah === null || failure?.actualTotalUah === undefined
      ? cart.subtotalUah
      : failure.actualTotalUah - shippingUah;
  const totalUah = subtotalUah + shippingUah;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const placed = await place({
      customerName,
      customerPhone,
      customerEmail: customerEmail === '' ? undefined : customerEmail,
      deliveryMethod,
      deliveryAddress,
      expectedTotalUah: totalUah,
      idempotencyKey,
    });

    if (placed) {
      router.push(`/${locale}/order/${placed.confirmationToken}?pay=1`);
    }
  };

  return (
    <section>
      <h1 className="font-display text-3xl leading-tight">{t('checkout.title')}</h1>

      {failure ? (
        <p
          role="status"
          className="mt-5 rounded-sm border border-gold-500 bg-gold-100/40 px-4 py-3 text-sm"
        >
          {t(FAILURE_KEY[failure.code] ?? 'checkout.failed')}
        </p>
      ) : null}

      {cart.lines.length === 0 ? <p className="mt-6 text-ink-600">{t('checkout.empty')}</p> : null}

      <form className="mt-6" onSubmit={(event) => void submit(event)}>
        <div className="space-y-4">
          <p className="flex flex-col gap-2">
            <label className="type-micro text-ink-600" htmlFor="checkout-name">
              {t('checkout.name')}
            </label>
            <input
              id="checkout-name"
              name="customerName"
              required
              minLength={2}
              maxLength={120}
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              className="rounded-sm border border-ink-300/40 px-4 py-3 text-sm"
            />
          </p>

          <p className="flex flex-col gap-2">
            <label className="type-micro text-ink-600" htmlFor="checkout-phone">
              {t('checkout.phone')}
            </label>
            <input
              id="checkout-phone"
              name="customerPhone"
              type="tel"
              required
              pattern="\+380[0-9]{9}"
              value={customerPhone}
              onChange={(event) => setCustomerPhone(event.target.value)}
              className="rounded-sm border border-ink-300/40 px-4 py-3 text-sm"
            />
          </p>

          <p className="flex flex-col gap-2">
            <label className="type-micro text-ink-600" htmlFor="checkout-email">
              {t('checkout.email')}
            </label>
            <input
              id="checkout-email"
              name="customerEmail"
              type="email"
              value={customerEmail}
              onChange={(event) => setCustomerEmail(event.target.value)}
              className="rounded-sm border border-ink-300/40 px-4 py-3 text-sm"
            />
          </p>

          <p className="flex flex-col gap-2">
            <label className="type-micro text-ink-600" htmlFor="checkout-address">
              {t('checkout.address')}
            </label>
            <input
              id="checkout-address"
              name="deliveryAddress"
              required
              minLength={4}
              maxLength={300}
              value={deliveryAddress}
              onChange={(event) => setDeliveryAddress(event.target.value)}
              className="rounded-sm border border-ink-300/40 px-4 py-3 text-sm"
            />
          </p>
        </div>

        <DeliveryPicker value={deliveryMethod} locale={locale} onChange={setDeliveryMethod} />

        <div className="mt-8">
          <OrderSummary
            lines={cart.lines}
            subtotalUah={subtotalUah}
            shippingUah={shippingUah}
            totalUah={totalUah}
            locale={locale}
          />
        </div>

        <button
          type="submit"
          disabled={cart.lines.length === 0 || status === 'placing'}
          className="mt-8 w-full rounded-sm bg-ink-900 px-6 py-4 text-sm text-paper transition-colors hover:bg-gold-500 disabled:cursor-not-allowed disabled:bg-ink-300"
        >
          {status === 'placing' ? t('checkout.placing') : t('checkout.place')}
        </button>
      </form>
    </section>
  );
}
