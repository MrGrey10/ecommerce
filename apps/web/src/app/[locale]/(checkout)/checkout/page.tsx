import type { CartView } from '@art-mento/shared-types';
import { readCart } from '@/shared/api/cart';
import { existingSession } from '@/shared/api/cart-session';
import { asLocale } from '@/shared/lib/locale';
import { CheckoutForm } from '@/features/checkout/ui/checkout-form';

const EMPTY: CartView = {
  lines: [],
  itemCount: 0,
  subtotalUah: 0,
  currency: 'UAH',
  issues: [],
  checkoutReady: false,
  updatedAt: new Date(0).toISOString(),
};

export default async function CheckoutPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const locale = asLocale((await params).locale);
  const session = await existingSession();
  const cart = session ? await readCart(session).catch(() => EMPTY) : EMPTY;

  return (
    <main className="mx-auto max-w-[720px] px-6 py-10">
      <CheckoutForm cart={cart} locale={locale} />
    </main>
  );
}
