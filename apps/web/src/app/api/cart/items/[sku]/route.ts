import { removeCartLine, setCartQuantity } from '@/shared/api/cart';
import { answer, existingSession, refreshSession } from '@/shared/api/cart-session';

export async function PATCH(
  request: Request,
  { params }: RouteContext<'/api/cart/items/[sku]'>,
): Promise<Response> {
  const { sku } = await params;
  const body = (await request.json().catch(() => ({}))) as { quantity?: unknown };
  const session = await existingSession();

  if (!session) {
    return Response.json(
      { error: { code: 'NOT_FOUND', message: 'there is no cart' } },
      { status: 404, headers: { 'cache-control': 'no-store' } },
    );
  }

  await refreshSession(session);

  return answer(() => setCartQuantity(session, sku, Number(body.quantity ?? 0)));
}

export async function DELETE(
  _request: Request,
  { params }: RouteContext<'/api/cart/items/[sku]'>,
): Promise<Response> {
  const { sku } = await params;
  const session = await existingSession();

  if (!session) {
    return Response.json(
      { error: { code: 'NOT_FOUND', message: 'there is no cart' } },
      { status: 404, headers: { 'cache-control': 'no-store' } },
    );
  }

  await refreshSession(session);

  return answer(() => removeCartLine(session, sku));
}
