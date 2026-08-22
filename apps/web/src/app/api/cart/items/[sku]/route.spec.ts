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

const SESSION = '3f2b9c3e-8a1d-4f6b-9c2e-1d5a7b3c9e01';

const emptyView = {
  lines: [],
  itemCount: 0,
  subtotalUah: 0,
  currency: 'UAH',
  issues: [],
  checkoutReady: false,
  updatedAt: '2026-08-22T10:00:00.000Z',
};

const params = Promise.resolve({ sku: 'AM-RING-W-16' });

describe('/api/cart/items/[sku]', () => {
  beforeEach(() => {
    vi.resetModules();
    cookieStore.clear();
    cookieSet.mockClear();
    process.env.API_URL = 'http://api.test/api';
    global.fetch = (() =>
      Promise.resolve(
        new Response(JSON.stringify(emptyView), { status: 200 }),
      )) as unknown as typeof fetch;
  });

  it('extends the cookie when a quantity changes', async () => {
    cookieStore.set('artmento_cart', { value: SESSION });
    const { PATCH } = await import('./route');

    const response = await PATCH(
      new Request('http://localhost:3000/api/cart/items/AM-RING-W-16', {
        method: 'PATCH',
        body: JSON.stringify({ quantity: 2 }),
      }),
      { params },
    );

    expect(response.status).toBe(200);
    expect(cookieSet.mock.calls[0][0]).toMatchObject({ value: SESSION, maxAge: 604_800 });
  });

  it('extends the cookie when a line goes', async () => {
    cookieStore.set('artmento_cart', { value: SESSION });
    const { DELETE } = await import('./route');

    const response = await DELETE(
      new Request('http://localhost:3000/api/cart/items/AM-RING-W-16', { method: 'DELETE' }),
      { params },
    );

    expect(response.status).toBe(200);
    expect(cookieSet.mock.calls[0][0]).toMatchObject({ value: SESSION, maxAge: 604_800 });
  });

  it('answers 404 and mints nothing when there is no cart to change', async () => {
    const { PATCH } = await import('./route');

    const response = await PATCH(
      new Request('http://localhost:3000/api/cart/items/AM-RING-W-16', {
        method: 'PATCH',
        body: JSON.stringify({ quantity: 2 }),
      }),
      { params },
    );

    expect(response.status).toBe(404);
    expect(cookieSet).not.toHaveBeenCalled();
  });
});
