import { cookies, draftMode } from 'next/headers';
import { PREVIEW_COOKIE } from '@/shared/admin/preview';

const FALLBACK = '/uk/shop';

export async function GET(request: Request): Promise<Response> {
  const target = new URL(request.url).searchParams.get('to') ?? FALLBACK;
  const safe = target.startsWith('/') && !target.startsWith('//') ? target : FALLBACK;

  const draft = await draftMode();
  draft.disable();

  const store = await cookies();
  store.delete(PREVIEW_COOKIE);

  return new Response(null, { status: 307, headers: { location: safe } });
}
