'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import type { PaymentHandoff } from '@art-mento/shared-types';

interface Props {
  payment: PaymentHandoff;
  autoSubmit: boolean;
  label: string;
}

export function LiqPayHandoff({ payment, autoSubmit, label }: Props) {
  const t = useTranslations();
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (autoSubmit) {
      form.current?.submit();
    }
  }, [autoSubmit]);

  return (
    <form ref={form} method="post" action={payment.url} className="mt-6">
      <input type="hidden" name="data" value={payment.data} readOnly />
      <input type="hidden" name="signature" value={payment.signature} readOnly />
      <button
        type="submit"
        className="w-full rounded-sm bg-ink-900 px-6 py-4 text-sm text-paper transition-colors hover:bg-gold-500"
      >
        {t(label)}
      </button>
    </form>
  );
}
