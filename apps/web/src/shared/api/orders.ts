import type {
  OrderByToken,
  PaymentStart,
  PlaceOrderInput,
  PlacedOrder,
  StartPaymentInput,
} from '@art-mento/shared-types';
import { CartApiError } from './cart';

const baseUrl = (): string => {
  const url = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL;

  if (!url) {
    throw new Error('API_URL is not configured, refusing to guess the api host');
  }

  return url;
};

const call = async <T>(path: string, init: RequestInit, sessionId?: string): Promise<T> => {
  const response = await fetch(`${baseUrl()}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      'content-type': 'application/json',
      ...(sessionId ? { 'x-cart-session': sessionId } : {}),
    },
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: { code?: string; message?: string; details?: unknown };
  };

  if (!response.ok) {
    throw new CartApiError(
      response.status,
      payload.error?.code ?? 'INTERNAL',
      payload.error?.message ?? 'the order could not be placed',
      payload.error?.details,
    );
  }

  return payload as T;
};

export const placeOrder = (sessionId: string, input: PlaceOrderInput): Promise<PlacedOrder> =>
  call<PlacedOrder>('/orders', { method: 'POST', body: JSON.stringify(input) }, sessionId);

export const readOrder = (token: string): Promise<OrderByToken> =>
  call<OrderByToken>(`/orders/by-token/${encodeURIComponent(token)}`, { method: 'GET' });

export const startPayment = (token: string, input: StartPaymentInput): Promise<PaymentStart> =>
  call<PaymentStart>(
    `/orders/by-token/${encodeURIComponent(token)}/payment`,
    { method: 'POST', body: JSON.stringify(input) },
  );
