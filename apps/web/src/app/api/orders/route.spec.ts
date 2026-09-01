import { beforeEach, describe, expect, it, vi } from 'vitest';

const SESSION = '9f1d2c3b-4a5e-6f70-8192-a3b4c5d6e7f8';
const cookieStore = new Map<string, { value: string }>();

vi.mock('next/headers', () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) => cookieStore.get(name),
      set: vi.fn(),
    }),
}));

const placed = {
  order: {
    orderNumber: 'AM-2026-0001',
    status: 'pending',
    lines: [],
    subtotalUah: 4599000,
    shippingUah: 8000,
    totalUah: 4607000,
    currency: 'UAH',
    delivery: { method: 'ukrposhta', address: 'Київ' },
    customer: { name: 'Оксана', phone: '+380671234567' },
    placedAt: '2026-08-23T10:00:00.000Z',
  },
  confirmationToken: 'b1c2d3e4-f5a6-7890-b1c2-d3e4f5a67890',
  payment: null,
};

const body = {
  customerName: 'Оксана Левченко',
  customerPhone: '+380671234567',
  deliveryMethod: 'ukrposhta',
  deliveryAddress: 'Київ, відділення 1',
  expectedTotalUah: 4607000,
  idempotencyKey: 'c1d2e3f4-a5b6-7890-c1d2-e3f4a5b67890',
};

describe('POST /api/orders', () => {
  let calls: { url: string; headers: Record<string, string> }[];

  beforeEach(() => {
    vi.resetModules();
    cookieStore.clear();
    calls = [];
    process.env.API_URL = 'http://api.test/api';
    global.fetch = ((url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string> });

      return Promise.resolve(new Response(JSON.stringify(placed), { status: 201 }));
    }) as unknown as typeof fetch;
  });

  it('refuses to place an order without a cart session', async () => {
    const { POST } = await import('./route');

    const response = await POST(
      new Request('http://localhost:3000/api/orders', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );

    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('forwards the session and answers the placed order', async () => {
    cookieStore.set('artmento_cart', { value: SESSION });
    const { POST } = await import('./route');

    const response = await POST(
      new Request('http://localhost:3000/api/orders', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );

    expect(calls[0].url).toBe('http://api.test/api/orders');
    expect(calls[0].headers['x-cart-session']).toBe(SESSION);
    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('passes a price change back with the lines that moved', async () => {
    cookieStore.set('artmento_cart', { value: SESSION });
    global.fetch = (() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: {
              code: 'PRICE_CHANGED',
              message: 'the price changed',
              details: { lines: [{ sku: 'AM-1', wasUah: 100, nowUah: 200 }] },
            },
          }),
          { status: 409 },
        ),
      )) as unknown as typeof fetch;
    const { POST } = await import('./route');

    const response = await POST(
      new Request('http://localhost:3000/api/orders', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );

    expect(response.status).toBe(409);
    const parsed = (await response.json()) as { error: { code: string; details: unknown } };
    expect(parsed.error.code).toBe('PRICE_CHANGED');
    expect(parsed.error.details).toEqual({ lines: [{ sku: 'AM-1', wasUah: 100, nowUah: 200 }] });
  });
});
