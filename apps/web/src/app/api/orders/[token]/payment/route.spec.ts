import { beforeEach, describe, expect, it } from 'vitest';

const TOKEN = '05378215-3258-408c-872d-8e5333570324';
const start = { method: 'stripe', url: 'https://checkout.stripe.com/c/pay/cs_test' };

describe('POST /api/orders/[token]/payment', () => {
  let calls: { url: string; body: string }[];

  beforeEach(() => {
    calls = [];
    process.env.API_URL = 'http://api.test/api';
    global.fetch = ((url: string, init: RequestInit) => {
      calls.push({ url, body: init.body as string });

      return Promise.resolve(new Response(JSON.stringify(start), { status: 200 }));
    }) as unknown as typeof fetch;
  });

  const post = async () => {
    const { POST } = await import('./route');

    return POST(
      new Request(`http://localhost:3000/api/orders/${TOKEN}/payment`, {
        method: 'POST',
        body: JSON.stringify({ method: 'stripe', locale: 'en' }),
      }),
      { params: Promise.resolve({ token: TOKEN }) } as never,
    );
  };

  it('forwards the body to the api and answers the start', async () => {
    const response = await post();

    expect(calls[0].url).toBe(`http://api.test/api/orders/by-token/${TOKEN}/payment`);
    expect(JSON.parse(calls[0].body)).toEqual({ method: 'stripe', locale: 'en' });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(start);
  });

  it('passes a method that is not available back as a conflict', async () => {
    global.fetch = (() =>
      Promise.resolve(
        new Response(JSON.stringify({ error: { code: 'CONFLICT', message: 'not available' } }), {
          status: 409,
        }),
      )) as unknown as typeof fetch;

    const response = await post();

    expect(response.status).toBe(409);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe('CONFLICT');
  });
});
