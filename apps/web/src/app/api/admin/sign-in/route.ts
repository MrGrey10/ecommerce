import { createHash, timingSafeEqual } from 'node:crypto';
import { AttemptLimit } from '@/shared/admin/attempt-limit';
import { createSessionCookie } from '@/shared/admin/session';

const MAX_ATTEMPTS = 5;
const MAX_ATTEMPTS_ALL_CALLERS = 50;
const MAX_TRACKED_CALLERS = 10_000;
const WINDOW_SECONDS = 60 * 15;

const attempts = new AttemptLimit({
  maxAttempts: MAX_ATTEMPTS,
  maxTotal: MAX_ATTEMPTS_ALL_CALLERS,
  maxKeys: MAX_TRACKED_CALLERS,
  windowSeconds: WINDOW_SECONDS,
});

const digest = (value: string): Buffer =>
  createHash('sha256').update(value, 'utf8').digest();

const matches = (presented: string, expected: string): boolean =>
  timingSafeEqual(digest(presented), digest(expected));

const callerOf = (request: Request): string => {
  const forwarded = request.headers.get('x-forwarded-for');

  if (!forwarded) {
    return 'unknown';
  }

  const hops = forwarded
    .split(',')
    .map((hop) => hop.trim())
    .filter((hop) => hop.length > 0);

  return hops[hops.length - 1] ?? 'unknown';
};

export async function POST(request: Request): Promise<Response> {
  const expected = process.env.ADMIN_PASSWORD;

  if (!expected) {
    return Response.json(
      { error: { code: 'INTERNAL', message: 'the editor is not configured' } },
      { status: 500 },
    );
  }

  const caller = callerOf(request);
  const verdict = attempts.check(caller);

  if (!verdict.allowed) {
    return Response.json(
      {
        error: {
          code: 'RATE_LIMITED',
          message: 'too many attempts, try again later',
        },
      },
      {
        status: 429,
        headers: { 'retry-after': String(verdict.retryAfterSeconds) },
      },
    );
  }

  const body: unknown = await request.json().catch(() => ({}));
  const password = (body as { password?: unknown }).password;

  if (typeof password !== 'string' || !matches(password, expected)) {
    attempts.recordFailure(caller);

    return Response.json(
      {
        error: { code: 'UNAUTHORIZED', message: 'that password does not match' },
      },
      { status: 401 },
    );
  }

  attempts.reset(caller);

  const cookie = createSessionCookie('editor');
  const headers = new Headers();
  headers.append(
    'set-cookie',
    `${cookie.name}=${cookie.value}; Path=${cookie.options.path}; Max-Age=${cookie.options.maxAge}; HttpOnly; SameSite=Lax${cookie.options.secure ? '; Secure' : ''}`,
  );

  return new Response(null, { status: 204, headers });
}
