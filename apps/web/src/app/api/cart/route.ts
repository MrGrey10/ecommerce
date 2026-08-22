import type { CartView } from '@art-mento/shared-types';
import { clearCart, readCart } from '@/shared/api/cart';
import { answer, existingSession, refreshSession } from '@/shared/api/cart-session';

const NO_STORE = { 'cache-control': 'no-store' };

const EMPTY: CartView = {
  lines: [],
  itemCount: 0,
  subtotalUah: 0,
  currency: 'UAH',
  issues: [],
  checkoutReady: false,
  updatedAt: new Date(0).toISOString(),
};

export async function GET(_request: Request): Promise<Response> {
  const session = await existingSession();

  if (!session) {
    return Response.json(EMPTY, { headers: NO_STORE });
  }

  return answer(() => readCart(session));
}

export async function DELETE(_request: Request): Promise<Response> {
  const session = await existingSession();

  if (!session) {
    return Response.json(EMPTY, { headers: NO_STORE });
  }

  await refreshSession(session);

  return answer(() => clearCart(session));
}
