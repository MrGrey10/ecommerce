'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Locale, OrderByToken } from '@art-mento/shared-types';
import { LiqPayHandoff } from './liqpay-handoff';
import { OrderSummary } from './order-summary';

interface Props {
  initial: OrderByToken;
  token: string;
  locale: Locale;
  autoPay: boolean;
}

const STATUS_KEY: Record<string, string> = {
  pending: 'checkout.awaitingPayment',
  paid: 'checkout.paid',
  cancelled: 'checkout.cancelled',
};

const POLL_INTERVAL_MS = 3000;
const POLL_LIMIT_MS = 120_000;

export function OrderConfirmation({ initial, token, locale, autoPay }: Props) {
  const t = useTranslations();
  const [synced, setSynced] = useState({ initial, token });
  const [read, setRead] = useState(initial);
  const [timedOut, setTimedOut] = useState(false);

  if (synced.initial !== initial || synced.token !== token) {
    setSynced({ initial, token });
    setRead(initial);
    setTimedOut(false);
  }

  const status = read.order.status;
  const payable = read.payment !== null;
  const polling = status === 'pending' && payable;
  const pollState = timedOut ? 'timedOut' : polling ? 'checking' : 'idle';

  useEffect(() => {
    if (!polling) {
      return;
    }

    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started > POLL_LIMIT_MS) {
        clearInterval(timer);
        setTimedOut(true);

        return;
      }

      void fetch(`/api/orders/${token}`, { cache: 'no-store' })
        .then((response) => (response.ok ? (response.json() as Promise<OrderByToken>) : null))
        .then((next) => {
          if (next) {
            setRead(next);
          }
        })
        .catch(() => undefined);
    }, POLL_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [polling, token]);

  return (
    <section>
      <h1 className="font-display text-3xl leading-tight">
        {t('checkout.orderNumber')} {read.order.orderNumber}
      </h1>

      <p className="mt-3 text-sm text-ink-600">{t(STATUS_KEY[status] ?? 'checkout.thanks')}</p>

      {pollState === 'checking' ? (
        <p className="mt-1 text-sm text-ink-600">{t('checkout.checking')}</p>
      ) : null}

      {pollState === 'timedOut' ? (
        <p className="mt-1 text-sm text-ink-600">{t('checkout.checkTimedOut')}</p>
      ) : null}

      {read.payment ? (
        <LiqPayHandoff
          payment={read.payment}
          autoSubmit={autoPay}
          label={autoPay ? 'checkout.pay' : 'checkout.payAgain'}
        />
      ) : null}

      <div className="mt-8">
        <OrderSummary
          lines={read.order.lines}
          subtotalUah={read.order.subtotalUah}
          shippingUah={read.order.shippingUah}
          totalUah={read.order.totalUah}
          locale={locale}
        />
      </div>
    </section>
  );
}
