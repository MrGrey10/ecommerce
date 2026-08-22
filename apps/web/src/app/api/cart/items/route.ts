import { addCartLine } from '@/shared/api/cart';
import { answer, writeSession } from '@/shared/api/cart-session';

export async function POST(request: Request): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as {
    sku?: unknown;
    quantity?: unknown;
  };
  const session = await writeSession();

  return answer(() =>
    addCartLine(session, String(body.sku ?? ''), Number(body.quantity ?? 0)),
  );
}
