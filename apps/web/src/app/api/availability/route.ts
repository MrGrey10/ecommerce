import { getAvailability } from '@/shared/api/content';

const MAX_SKUS = 100;

export async function GET(request: Request): Promise<Response> {
  const requested = (new URL(request.url).searchParams.get('skus') ?? '')
    .split(',')
    .map((sku) => sku.trim())
    .filter((sku) => sku.length > 0);

  const headers = { 'cache-control': 'no-store' };

  if (requested.length === 0) {
    return Response.json([], { headers });
  }

  if (requested.length > MAX_SKUS) {
    return Response.json(
      { error: { code: 'VALIDATION_FAILED', message: `at most ${MAX_SKUS} skus per request` } },
      { status: 400, headers },
    );
  }

  try {
    return Response.json(await getAvailability(requested), { headers });
  } catch {
    return Response.json([], { headers });
  }
}
