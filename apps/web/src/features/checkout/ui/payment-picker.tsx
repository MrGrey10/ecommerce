'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Locale, PaymentMethod, PaymentStart } from '@art-mento/shared-types';
import { LiqPayHandoff } from './liqpay-handoff';

interface Props {
  token: string;
  methods: PaymentMethod[];
  locale: Locale;
}

export function PaymentPicker({ token, methods, locale }: Props) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [handoff, setHandoff] = useState<Extract<PaymentStart, { method: 'liqpay' }> | null>(null);

  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setBusy(false);
        setHandoff(null);
      }
    };

    window.addEventListener('pageshow', restore);

    return () => window.removeEventListener('pageshow', restore);
  }, []);

  const start = async (method: PaymentMethod) => {
    if (busy) {
      return;
    }

    setBusy(true);
    setUnavailable(false);

    try {
      const response = await fetch(`/api/orders/${token}/payment`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ method, locale }),
      });

      if (!response.ok) {
        setUnavailable(true);
        setBusy(false);

        return;
      }

      const started = (await response.json()) as PaymentStart;

      if (started.method === 'stripe') {
        window.location.assign(started.url);
      } else {
        setHandoff(started);
      }
    } catch {
      setUnavailable(true);
      setBusy(false);
    }
  };

  return (
    <div className="mt-6">
      <p className="text-sm text-ink-600">{t('checkout.choosePayment')}</p>

      <div className="mt-3 flex flex-col gap-3">
        {methods.map((method) => (
          <button
            key={method}
            type="button"
            disabled={busy}
            onClick={() => void start(method)}
            className="w-full rounded-sm bg-ink-900 px-6 py-4 text-sm text-paper transition-colors hover:bg-gold-500 disabled:opacity-60"
          >
            {t(`checkout.method.${method}`)}
          </button>
        ))}
      </div>

      {unavailable ? (
        <p role="alert" className="mt-3 text-sm text-ink-600">
          {t('checkout.paymentUnavailable')}
        </p>
      ) : null}

      {handoff ? (
        <LiqPayHandoff payment={handoff.handoff} autoSubmit label="checkout.method.liqpay" />
      ) : null}
    </div>
  );
}
