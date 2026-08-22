import { beforeEach, describe, expect, it, vi } from 'vitest';

const cookieStore = new Map<string, { value: string }>();
const cookieSet = vi.fn((options: { name: string; value: string }) =>
  cookieStore.set(options.name, { value: options.value }),
);

vi.mock('next/headers', () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) => cookieStore.get(name),
      set: cookieSet,
    }),
}));

const emptyView = {
  lines: [],
  itemCount: 0,
  subtotalUah: 0,
  currency: 'UAH',
  issues: [],
  checkoutReady: false,
  updatedAt: '2026-08-22T10:00:00.000Z',
};

describe('GET /api/cart', () => {
  let calls: { url: string; headers: Record<string, string> }[];

  beforeEach(() => {
    vi.resetModules();
    cookieStore.clear();
    cookieSet.mockClear();
    calls = [];
    process.env.API_URL = 'http://api.test/api';
    global.fetch = ((url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string> });

      return Promise.resolve(new Response(JSON.stringify(emptyView), { status: 200 }));
    }) as unknown as typeof fetch;
  });

  it('answers an empty cart and mints no cookie when there is no session', async () => {
    const { GET } = await import('./route');

    const response = await GET(new Request('http://localhost:3000/api/cart'));

    expect(response.status).toBe(200);
    expect(cookieSet).not.toHaveBeenCalled();
    expect(calls).toHaveLength(0);
  });

  it('forwards an existing session to the api', async () => {
    cookieStore.set('artmento_cart', { value: 'session-1' });
    const { GET } = await import('./route');

    await GET(new Request('http://localhost:3000/api/cart'));

    expect(calls[0].url).toBe('http://api.test/api/cart');
    expect(calls[0].headers['x-cart-session']).toBe('session-1');
  });

  it('never caches a cart', async () => {
    cookieStore.set('artmento_cart', { value: 'session-1' });
    const { GET } = await import('./route');

    const response = await GET(new Request('http://localhost:3000/api/cart'));

    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('says the cart is unavailable when the api cannot answer', async () => {
    cookieStore.set('artmento_cart', { value: 'session-1' });
    global.fetch = (() =>
      Promise.resolve(
        new Response(JSON.stringify({ error: { code: 'SERVICE_UNAVAILABLE' } }), { status: 503 }),
      )) as unknown as typeof fetch;
    const { GET } = await import('./route');

    const response = await GET(new Request('http://localhost:3000/api/cart'));

    expect(response.status).toBe(503);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
      'SERVICE_UNAVAILABLE',
    );
  });
});
