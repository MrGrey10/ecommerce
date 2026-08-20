import { beforeEach, describe, expect, it, vi } from 'vitest';

const getAvailability = vi.fn();

vi.mock('@/shared/api/content', () => ({
  getAvailability: (skus: string[]) => getAvailability(skus),
}));

const get = async (query: string) => {
  const { GET } = await import('./route');

  return GET(new Request(`http://localhost:3000/api/availability${query}`));
};

describe('GET /api/availability', () => {
  beforeEach(() => {
    getAvailability.mockReset();
    getAvailability.mockResolvedValue([{ sku: 'AM-1', available: 2, priceUah: 100, isMadeToOrder: false }]);
  });

  it('passes the requested skus through to the api', async () => {
    const response = await get('?skus=AM-1,AM-2');

    expect(response.status).toBe(200);
    expect(getAvailability).toHaveBeenCalledWith(['AM-1', 'AM-2']);
  });

  it('answers with an empty list when no skus are asked for', async () => {
    const response = await get('');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
    expect(getAvailability).not.toHaveBeenCalled();
  });

  it('refuses an unreasonable number of skus rather than passing it on', async () => {
    const response = await get(`?skus=${Array.from({ length: 101 }, (_, i) => `AM-${i}`).join(',')}`);

    expect(response.status).toBe(400);
    expect(getAvailability).not.toHaveBeenCalled();
  });

  it('answers with an empty list when the api fails, so the page still works', async () => {
    getAvailability.mockRejectedValue(new Error('api down'));

    const response = await get('?skus=AM-1');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
  });

  it('is never cached', async () => {
    const response = await get('?skus=AM-1');

    expect(response.headers.get('cache-control')).toContain('no-store');
  });
});
