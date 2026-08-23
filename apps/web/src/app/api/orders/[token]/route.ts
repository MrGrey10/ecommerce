import { readOrder } from '@/shared/api/orders';
import { answerOrder } from '@/shared/api/cart-session';

export async function GET(
  _request: Request,
  { params }: RouteContext<'/api/orders/[token]'>,
): Promise<Response> {
  const { token } = await params;

  return answerOrder(() => readOrder(token), 200);
}
