import Redis from 'ioredis';
import { RedisCartStore } from '../src/contexts/cart/infrastructure/redis-cart.store';

describe('RedisCartStore', () => {
  let redis: Redis;
  let store: RedisCartStore;

  const session = () => `test-${Math.random().toString(36).slice(2, 10)}`;

  beforeAll(() => {
    redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6380');
    store = new RedisCartStore(redis);
  });

  afterAll(async () => {
    await redis.quit();
  });

  it('answers null for a session it has never seen', async () => {
    expect(await store.read(session())).toBeNull();
  });

  it('reads back exactly what it wrote', async () => {
    const id = session();
    const cart = {
      lines: [
        {
          sku: 'AM-1',
          quantity: 2,
          addedPriceUah: 4599000,
          addedAt: '2026-08-22T10:00:00.000Z',
        },
      ],
      updatedAt: '2026-08-22T10:00:00.000Z',
    };

    await store.write(id, cart);

    expect(await store.read(id)).toEqual(cart);
  });

  it('gives a written cart the seven day ttl', async () => {
    const id = session();
    await store.write(id, { lines: [], updatedAt: '2026-08-22T10:00:00.000Z' });

    const ttl = await store.ttlSeconds(id);

    expect(ttl).toBeGreaterThan(604_000);
    expect(ttl).toBeLessThanOrEqual(604_800);
  });

  it('refreshes the ttl on a later write', async () => {
    const id = session();
    await store.write(id, { lines: [], updatedAt: '2026-08-22T10:00:00.000Z' });
    await redis.expire(`cart:${id}`, 60);

    await store.write(id, { lines: [], updatedAt: '2026-08-22T11:00:00.000Z' });

    expect(await store.ttlSeconds(id)).toBeGreaterThan(604_000);
  });

  it('forgets a cleared cart', async () => {
    const id = session();
    await store.write(id, { lines: [], updatedAt: '2026-08-22T10:00:00.000Z' });

    await store.clear(id);

    expect(await store.read(id)).toBeNull();
  });

  it('treats a corrupt value as no cart, rather than throwing', async () => {
    const id = session();
    await redis.set(`cart:${id}`, 'not json');

    expect(await store.read(id)).toBeNull();
  });
});
