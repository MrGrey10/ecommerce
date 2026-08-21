import { cookies, draftMode } from 'next/headers';
import {
  PREVIEW_COOKIE,
  encodePreviewTarget,
  isSafeProductPath,
  verifyPreviewToken,
} from '@/shared/admin/preview';

const PREVIEW_TTL_SECONDS = 60 * 30;

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.PREVIEW_SECRET;

  if (!secret) {
    return Response.json(
      { error: { code: 'INTERNAL', message: 'preview is not configured' } },
      { status: 500 },
    );
  }

  const params = new URL(request.url).searchParams;
  const id = params.get('id') ?? '';
  const token = params.get('token') ?? '';
  const slug = params.get('slug') ?? '';
  const sku = params.get('sku') ?? '';
  const locale = params.get('locale') === 'en' ? 'en' : 'uk';

  if (!isSafeProductPath(slug, sku)) {
    return Response.json(
      { error: { code: 'VALIDATION_FAILED', message: 'that is not a product path' } },
      { status: 400 },
    );
  }

  if (!token || !id || !verifyPreviewToken(token, id, secret)) {
    return Response.json(
      { error: { code: 'FORBIDDEN', message: 'this preview link is not valid any more' } },
      { status: 401 },
    );
  }

  const draft = await draftMode();
  draft.enable();

  const store = await cookies();
  store.set({
    name: PREVIEW_COOKIE,
    value: encodePreviewTarget({ id, token }),
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: PREVIEW_TTL_SECONDS,
  });

  return new Response(null, {
    status: 307,
    headers: { location: `/${locale}/product/${slug}/${sku}` },
  });
}
