import { notFound } from 'next/navigation';
import { readOrder } from '@/shared/api/orders';
import { asLocale } from '@/shared/lib/locale';
import { OrderConfirmation } from '@/features/checkout/ui/order-confirmation';

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; token: string }>;
  searchParams: Promise<{ pay?: string }>;
}) {
  const { locale: rawLocale, token } = await params;
  const locale = asLocale(rawLocale);
  const read = await readOrder(token).catch(() => null);

  if (!read) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-[720px] px-6 py-10">
      <OrderConfirmation
        initial={read}
        token={token}
        locale={locale}
        autoPay={(await searchParams).pay === '1'}
      />
    </main>
  );
}
