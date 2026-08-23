import type { CartView } from '@art-mento/shared-types';

export const CART_COOKIE = 'artmento_cart';

export class CartApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'CartApiError';
  }
}

const baseUrl = (): string => {
  const url = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL;

  if (!url) {
    throw new Error('API_URL is not configured, refusing to guess the api host');
  }

  return url;
};

const call = async (
  path: string,
  sessionId: string,
  init: RequestInit = {},
): Promise<CartView> => {
  if (typeof window !== 'undefined') {
    throw new Error('the cart api client is server side only');
  }

  const response = await fetch(`${baseUrl()}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      ...(init.headers ?? {}),
      'content-type': 'application/json',
      'x-cart-session': sessionId,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      error?: { code?: string; message?: string };
    };

    throw new CartApiError(
      response.status,
      body.error?.code ?? 'INTERNAL',
      body.error?.message ?? `the api answered ${response.status}`,
    );
  }

  return (await response.json()) as CartView;
};

export const readCart = (sessionId: string) => call('/cart', sessionId);

export const addCartLine = (sessionId: string, sku: string, quantity: number) =>
  call('/cart/items', sessionId, {
    method: 'POST',
    body: JSON.stringify({ sku, quantity }),
  });

export const setCartQuantity = (sessionId: string, sku: string, quantity: number) =>
  call(`/cart/items/${encodeURIComponent(sku)}`, sessionId, {
    method: 'PATCH',
    body: JSON.stringify({ quantity }),
  });

export const removeCartLine = (sessionId: string, sku: string) =>
  call(`/cart/items/${encodeURIComponent(sku)}`, sessionId, { method: 'DELETE' });

export const clearCart = (sessionId: string) => call('/cart', sessionId, { method: 'DELETE' });
