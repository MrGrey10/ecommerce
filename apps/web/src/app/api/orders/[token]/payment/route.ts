import { startPayment } from '@/shared/api/orders';
import { answerOrder } from '@/shared/api/cart-session';

export async function POST(
  request: Request,
  { params }: RouteContext<'/api/orders/[token]/payment'>,
): Promise<Response> {
  const { token } = await params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  return answerOrder(() => startPayment(token, body as never), 200);
}
