import { timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';

const CATALOG_TAG = 'catalog';
const PURGE_PROFILE = 'max';

const matchesSecret = (presented: string, expected: string): boolean => {
  const a = Buffer.from(presented);
  const b = Buffer.from(expected);

  return a.length === b.length && timingSafeEqual(a, b);
};

const readSlug = async (request: Request): Promise<string | null> => {
  try {
    const body: unknown = await request.json();
    const slug = (body as { slug?: unknown } | null)?.slug;

    return typeof slug === 'string' && slug.length > 0 ? slug : null;
  } catch {
    return null;
  }
};

export async function POST(request: Request): Promise<Response> {
  const expected = process.env.REVALIDATE_SECRET;

  if (!expected) {
    return Response.json(
      { error: { code: 'INTERNAL', message: 'revalidation is not configured' } },
      { status: 500 },
    );
  }

  const header = request.headers.get('authorization') ?? '';
  const presented = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';

  if (!matchesSecret(presented, expected)) {
    return Response.json(
      { error: { code: 'FORBIDDEN', message: 'invalid revalidation token' } },
      { status: 401 },
    );
  }

  const slug = await readSlug(request);

  revalidateTag(CATALOG_TAG, PURGE_PROFILE);

  if (slug) {
    revalidateTag(`product:${slug}`, PURGE_PROFILE);
  }

  return Response.json({ revalidated: true, slug });
}
