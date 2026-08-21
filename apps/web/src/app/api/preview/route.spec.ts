import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const enable = vi.fn();
const disable = vi.fn();
const cookieSet = vi.fn();
const cookieDelete = vi.fn();

vi.mock('next/headers', () => ({
  draftMode: () => Promise.resolve({ enable, disable }),
  cookies: () => Promise.resolve({ set: cookieSet, delete: cookieDelete }),
}));

const SECRET = 'p'.repeat(32);
const PRODUCT_ID = '9c3f1b6e-0f6f-4c2e-9a1a-1a2b3c4d5e6f';

const token = (subject = PRODUCT_ID, secret = SECRET) =>
  jwt.sign({ aud: 'preview' }, secret, { algorithm: 'HS256', subject, expiresIn: 600 });

const get = async (query: string) => {
  const { GET } = await import('./route');

  return GET(new Request(`http://localhost:3000/api/preview${query}`));
};

describe('GET /api/preview', () => {
  beforeEach(() => {
    vi.resetModules();
    enable.mockClear();
    disable.mockClear();
    cookieSet.mockClear();
    process.env.PREVIEW_SECRET = SECRET;
  });

  it('lets the cookie die with the token, never outlive it', async () => {
    const response = await get(
      `?id=${PRODUCT_ID}&token=${token()}&slug=ring&sku=AM-1`,
    );

    expect(response.status).toBe(307);
    expect(cookieSet).toHaveBeenCalledTimes(1);
    const { maxAge } = cookieSet.mock.calls[0][0] as { maxAge: number };
    expect(maxAge).toBeGreaterThan(0);
    expect(maxAge).toBeLessThanOrEqual(600);
  });

  it('refuses a preview target with no sku, rather than 500ing later', async () => {
    const response = await get(`?id=${PRODUCT_ID}&token=${token()}&slug=ring&sku=`);

    expect(response.status).toBe(400);
    expect(enable).not.toHaveBeenCalled();
  });

  it('refuses a request with no token', async () => {
    const response = await get(`?id=${PRODUCT_ID}&slug=ring&sku=AM-1`);

    expect(response.status).toBe(401);
    expect(enable).not.toHaveBeenCalled();
  });

  it('refuses a token signed with another secret', async () => {
    const response = await get(
      `?id=${PRODUCT_ID}&slug=ring&sku=AM-1&token=${token(PRODUCT_ID, 'x'.repeat(32))}`,
    );

    expect(response.status).toBe(401);
    expect(enable).not.toHaveBeenCalled();
  });

  it('refuses an expired token', async () => {
    const expired = jwt.sign({ aud: 'preview' }, SECRET, {
      algorithm: 'HS256',
      subject: PRODUCT_ID,
      expiresIn: -60,
    });

    expect((await get(`?id=${PRODUCT_ID}&slug=ring&sku=AM-1&token=${expired}`)).status).toBe(401);
  });

  it('refuses a token minted for another product', async () => {
    const other = token('11111111-1111-1111-1111-111111111111');

    expect((await get(`?id=${PRODUCT_ID}&slug=ring&sku=AM-1&token=${other}`)).status).toBe(401);
  });

  it('refuses a token without the preview audience', async () => {
    const wrongAudience = jwt.sign({ aud: 'session' }, SECRET, {
      algorithm: 'HS256',
      subject: PRODUCT_ID,
      expiresIn: 600,
    });

    expect((await get(`?id=${PRODUCT_ID}&slug=ring&sku=AM-1&token=${wrongAudience}`)).status).toBe(
      401,
    );
  });

  it('enables draft mode and redirects to the product for a valid token', async () => {
    const response = await get(`?id=${PRODUCT_ID}&slug=ring&sku=AM-1&token=${token()}`);

    expect(enable).toHaveBeenCalledOnce();
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('/uk/product/ring/AM-1');
  });

  it('remembers which draft to show, in an httpOnly cookie', async () => {
    await get(`?id=${PRODUCT_ID}&slug=ring&sku=AM-1&token=${token()}`);

    expect(cookieSet).toHaveBeenCalledWith(
      expect.objectContaining({
        name: expect.any(String),
        httpOnly: true,
        sameSite: 'lax',
      }),
    );
  });

  it('honours the locale when one is asked for', async () => {
    const response = await get(
      `?id=${PRODUCT_ID}&slug=ring&sku=AM-1&locale=en&token=${token()}`,
    );

    expect(response.headers.get('location')).toBe('/en/product/ring/AM-1');
  });

  it('refuses a redirect target outside the storefront', async () => {
    const response = await get(
      `?id=${PRODUCT_ID}&slug=../../evil&sku=AM-1&token=${token()}`,
    );

    expect(response.status).toBe(400);
    expect(enable).not.toHaveBeenCalled();
  });

  it('fails closed with no secret configured', async () => {
    delete process.env.PREVIEW_SECRET;

    expect((await get(`?id=${PRODUCT_ID}&slug=ring&sku=AM-1&token=${token()}`)).status).toBe(500);
  });
});

describe('GET /api/preview/exit', () => {
  beforeEach(() => {
    vi.resetModules();
    disable.mockClear();
    cookieDelete.mockClear();
  });

  it('turns draft mode off, clears the cookie and returns to the page', async () => {
    const { GET } = await import('./exit/route');
    const response = await GET(
      new Request('http://localhost:3000/api/preview/exit?to=/uk/product/ring/AM-1'),
    );

    expect(disable).toHaveBeenCalledOnce();
    expect(cookieDelete).toHaveBeenCalled();
    expect(response.headers.get('location')).toBe('/uk/product/ring/AM-1');
  });

  it('falls back to the shop when asked to return somewhere unsafe', async () => {
    const { GET } = await import('./exit/route');
    const response = await GET(
      new Request('http://localhost:3000/api/preview/exit?to=https://evil.test'),
    );

    expect(response.headers.get('location')).toBe('/uk/shop');
  });
});
