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

const add = (POST: (request: Request) => Promise<Response>) =>
  POST(
    new Request('http://localhost:3000/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ sku: 'AM-RING-W-16', quantity: 1 }),
    }),
  );

describe('POST /api/cart/items', () => {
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

  it('mints one httpOnly session and forwards it when the shopper has no cookie', async () => {
    const { POST } = await import('./route');

    const response = await add(POST);

    expect(response.status).toBe(200);
    expect(cookieSet).toHaveBeenCalledTimes(1);

    const minted = cookieSet.mock.calls[0][0] as {
      name: string;
      value: string;
      httpOnly: boolean;
      sameSite: string;
      maxAge: number;
    };
    expect(minted.name).toBe('artmento_cart');
    expect(minted.httpOnly).toBe(true);
    expect(minted.sameSite).toBe('lax');
    expect(minted.maxAge).toBe(604_800);
    expect(calls[0].headers['x-cart-session']).toBe(minted.value);
  });

  it('reuses the session it already minted rather than starting a second cart', async () => {
    const { POST } = await import('./route');
    await add(POST);
    const minted = (cookieSet.mock.calls[0][0] as { value: string }).value;
    cookieSet.mockClear();

    await add(POST);

    expect(cookieSet.mock.calls.map(([options]) => options.value)).toEqual([minted]);
    expect(calls).toHaveLength(2);
    expect(calls[1].headers['x-cart-session']).toBe(minted);
  });

  it('extends the cookie on a later add, so a week of shopping keeps the basket', async () => {
    const { POST } = await import('./route');
    await add(POST);
    cookieSet.mockClear();

    await add(POST);

    expect(cookieSet).toHaveBeenCalledTimes(1);
    expect(cookieSet.mock.calls[0][0]).toMatchObject({
      name: 'artmento_cart',
      httpOnly: true,
      maxAge: 604_800,
    });
  });

  it('never caches an add', async () => {
    const { POST } = await import('./route');

    const response = await add(POST);

    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});
