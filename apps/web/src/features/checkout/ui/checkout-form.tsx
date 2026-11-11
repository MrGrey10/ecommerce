'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  DELIVERY_METHODS,
  type CartView,
  type DeliveryMethod,
  placeOrderInputSchema,
  type Locale,
} from '@art-mento/shared-types';
import { Field } from '@/shared/ui/field';
import { useFieldValidation } from '@/shared/lib/use-field-validation';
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
  const fieldIssues = useCheckout((state) => state.fieldIssues);
  const validation = useFieldValidation(placeOrderInputSchema);
  const { showServerIssues } = validation;
  const formRef = useRef<HTMLFormElement>(null);
  const [refusals, setRefusals] = useState(0);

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

  useEffect(() => {
    if (Object.keys(fieldIssues).length > 0) {
      showServerIssues(fieldIssues);
      useCheckout.setState({ fieldIssues: {} });
    }
  }, [fieldIssues, showServerIssues]);

  useEffect(() => {
    if (refusals > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [refusals]);

  const draft = () => ({
    customerName,
    customerPhone,
    customerEmail: customerEmail === '' ? undefined : customerEmail,
    deliveryMethod,
    deliveryAddress,
    expectedTotalUah: totalUah,
    idempotencyKey,
  });

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsed = validation.validate(draft());

    if (!parsed) {
      setRefusals((count) => count + 1);

      return;
    }

    const placed = await place(parsed);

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

      <form ref={formRef} noValidate className="mt-6" onSubmit={(event) => void submit(event)}>
        <div className="space-y-4">
          <Field
            id="checkout-name"
            label={t('checkout.name')}
            error={validation.errorFor('customerName')}
          >
            <input
              id="checkout-name"
              name="customerName"
              required
              minLength={2}
              maxLength={120}
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              onBlur={() => validation.blur('customerName', draft())}
              className="rounded-sm border border-ink-300/40 px-4 py-3 text-sm"
            />
          </Field>

          <Field
            id="checkout-phone"
            label={t('checkout.phone')}
            error={validation.errorFor('customerPhone')}
          >
            <input
              id="checkout-phone"
              name="customerPhone"
              type="tel"
              required
              pattern="\+380[0-9]{9}"
              value={customerPhone}
              onChange={(event) => setCustomerPhone(event.target.value)}
              onBlur={() => validation.blur('customerPhone', draft())}
              className="rounded-sm border border-ink-300/40 px-4 py-3 text-sm"
            />
          </Field>

          <Field
            id="checkout-email"
            label={t('checkout.email')}
            error={validation.errorFor('customerEmail')}
          >
            <input
              id="checkout-email"
              name="customerEmail"
              type="email"
              value={customerEmail}
              onChange={(event) => setCustomerEmail(event.target.value)}
              onBlur={() => validation.blur('customerEmail', draft())}
              className="rounded-sm border border-ink-300/40 px-4 py-3 text-sm"
            />
          </Field>

          <Field
            id="checkout-address"
            label={t('checkout.address')}
            error={validation.errorFor('deliveryAddress')}
          >
            <input
              id="checkout-address"
              name="deliveryAddress"
              required
              minLength={4}
              maxLength={300}
              value={deliveryAddress}
              onChange={(event) => setDeliveryAddress(event.target.value)}
              onBlur={() => validation.blur('deliveryAddress', draft())}
              className="rounded-sm border border-ink-300/40 px-4 py-3 text-sm"
            />
          </Field>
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
