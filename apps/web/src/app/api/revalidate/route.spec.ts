import { beforeEach, describe, expect, it, vi } from 'vitest';

const revalidateTag = vi.fn();

vi.mock('next/cache', () => ({
  revalidateTag: (tag: string, profile: string) => revalidateTag(tag, profile),
}));

const SECRET = 'r'.repeat(32);

const post = async (body: unknown, authorization?: string) => {
  const { POST } = await import('./route');

  return POST(
    new Request('http://localhost:3000/api/revalidate', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(authorization ? { authorization } : {}),
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
};

describe('POST /api/revalidate', () => {
  beforeEach(() => {
    revalidateTag.mockClear();
    vi.resetModules();
    process.env.REVALIDATE_SECRET = SECRET;
  });

  it('refuses a request with no authorization header', async () => {
    const response = await post({ slug: 'ring' });

    expect(response.status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('refuses a wrong secret', async () => {
    const response = await post({ slug: 'ring' }, `Bearer ${'x'.repeat(32)}`);

    expect(response.status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('refuses a secret of a different length without leaking through the comparison', async () => {
    const response = await post({ slug: 'ring' }, 'Bearer short');

    expect(response.status).toBe(401);
  });

  it('revalidates the catalog and the product tag', async () => {
    const response = await post({ slug: 'diamond-ring', skus: ['AM-1'] }, `Bearer ${SECRET}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ revalidated: true, slug: 'diamond-ring' });
    expect(revalidateTag).toHaveBeenCalledWith('catalog', 'max');
    expect(revalidateTag).toHaveBeenCalledWith('product:diamond-ring', 'max');
  });

  it('revalidates the catalog only when the body carries no slug', async () => {
    const response = await post({}, `Bearer ${SECRET}`);

    expect(response.status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledExactlyOnceWith('catalog', 'max');
  });

  it('still revalidates the catalog when the body is not json', async () => {
    const response = await post('not json at all', `Bearer ${SECRET}`);

    expect(response.status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledExactlyOnceWith('catalog', 'max');
  });

  it('ignores a slug that is not a string', async () => {
    const response = await post({ slug: 42 }, `Bearer ${SECRET}`);

    expect(response.status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledExactlyOnceWith('catalog', 'max');
  });

  it('fails closed when the server has no secret configured', async () => {
    delete process.env.REVALIDATE_SECRET;

    const response = await post({ slug: 'ring' }, `Bearer ${SECRET}`);

    expect(response.status).toBe(500);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
