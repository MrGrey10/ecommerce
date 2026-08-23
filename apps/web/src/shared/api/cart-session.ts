import { cookies } from 'next/headers';
import { randomUUID } from 'node:crypto';
import { cartSessionIdSchema, type CartView } from '@art-mento/shared-types';
import { CART_COOKIE, CartApiError } from '@/shared/api/cart';

const NO_STORE = { 'cache-control': 'no-store' };

export const sessionCookie = (value: string) => ({
  name: CART_COOKIE,
  value,
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 604_800,
});

export const existingSession = async (): Promise<string | null> => {
  const store = await cookies();
  const parsed = cartSessionIdSchema.safeParse(store.get(CART_COOKIE)?.value);

  return parsed.success ? parsed.data : null;
};

export const refreshSession = async (sessionId: string): Promise<void> => {
  const store = await cookies();
  store.set(sessionCookie(sessionId));
};

const mintSession = async (): Promise<string> => {
  const id = randomUUID();
  await refreshSession(id);

  return id;
};

export const writeSession = async (): Promise<string> => {
  const existing = await existingSession();

  if (!existing) {
    return mintSession();
  }

  await refreshSession(existing);

  return existing;
};

export const answer = async (work: () => Promise<CartView>): Promise<Response> => {
  try {
    return Response.json(await work(), { headers: NO_STORE });
  } catch (error) {
    if (error instanceof CartApiError) {
      return Response.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status, headers: NO_STORE },
      );
    }

    return Response.json(
      { error: { code: 'SERVICE_UNAVAILABLE', message: 'the cart is unavailable' } },
      { status: 503, headers: NO_STORE },
    );
  }
};

export const answerOrder = async <T>(work: () => Promise<T>, status: number): Promise<Response> => {
  try {
    return Response.json(await work(), { status, headers: NO_STORE });
  } catch (error) {
    if (error instanceof CartApiError) {
      return Response.json(
        { error: { code: error.code, message: error.message, details: error.details } },
        { status: error.status, headers: NO_STORE },
      );
    }

    return Response.json(
      { error: { code: 'SERVICE_UNAVAILABLE', message: 'the shop is unavailable' } },
      { status: 503, headers: NO_STORE },
    );
  }
};
