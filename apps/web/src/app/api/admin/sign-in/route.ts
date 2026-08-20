import { timingSafeEqual } from 'node:crypto';
import { createSessionCookie } from '@/shared/admin/session';

const matches = (presented: string, expected: string): boolean => {
  const a = Buffer.from(presented);
  const b = Buffer.from(expected);

  return a.length === b.length && timingSafeEqual(a, b);
};

export async function POST(request: Request): Promise<Response> {
  const expected = process.env.ADMIN_PASSWORD;

  if (!expected) {
    return Response.json(
      { error: { code: 'INTERNAL', message: 'the editor is not configured' } },
      { status: 500 },
    );
  }

  const body: unknown = await request.json().catch(() => ({}));
  const password = (body as { password?: unknown }).password;

  if (typeof password !== 'string' || !matches(password, expected)) {
    return Response.json(
      { error: { code: 'FORBIDDEN', message: 'that password does not match' } },
      { status: 401 },
    );
  }

  const cookie = createSessionCookie('editor');
  const headers = new Headers();
  headers.append(
    'set-cookie',
    `${cookie.name}=${cookie.value}; Path=${cookie.options.path}; Max-Age=${cookie.options.maxAge}; HttpOnly; SameSite=Lax${cookie.options.secure ? '; Secure' : ''}`,
  );

  return new Response(null, { status: 204, headers });
}
