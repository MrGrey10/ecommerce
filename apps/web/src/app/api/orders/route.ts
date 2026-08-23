import { placeOrder } from '@/shared/api/orders';
import { answerOrder, existingSession } from '@/shared/api/cart-session';

export async function POST(request: Request): Promise<Response> {
  const session = await existingSession();

  if (!session) {
    return Response.json(
      { error: { code: 'VALIDATION_FAILED', message: 'there is no cart to order from' } },
      { status: 400, headers: { 'cache-control': 'no-store' } },
    );
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  return answerOrder(() => placeOrder(session, body as never), 201);
}
