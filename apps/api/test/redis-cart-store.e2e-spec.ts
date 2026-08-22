import { randomUUID } from 'node:crypto';
import Redis from 'ioredis';
import { CartStoreUnavailableError } from '../src/contexts/cart/cart-store-unavailable.error';
import { RedisCartStore } from '../src/contexts/cart/infrastructure/redis-cart.store';
import { createRedisClient } from '../src/system/redis/redis.module';

describe('RedisCartStore', () => {
  let redis: Redis;
  let store: RedisCartStore;

  const session = () => randomUUID();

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

  describe('when redis is unreachable', () => {
    let offline: Redis;
    let offlineStore: RedisCartStore;

    beforeAll(() => {
      offline = createRedisClient('redis://localhost:6399', {
        connectTimeout: 200,
        maxRetriesPerRequest: 1,
        disconnectTimeout: 100,
      });
      offlineStore = new RedisCartStore(offline);
    });

    afterAll(() => {
      offline.disconnect();
    });

    it('handles its own error events, so an outage logs instead of printing a raw driver stack', () => {
      expect(offline.listenerCount('error')).toBeGreaterThan(0);
    });

    it('fails a read with an error the api can answer 503 to', async () => {
      await expect(offlineStore.read(session())).rejects.toBeInstanceOf(
        CartStoreUnavailableError,
      );
      await expect(offlineStore.read(session())).rejects.toMatchObject({
        code: 'SERVICE_UNAVAILABLE',
      });
    });

    it('fails a write the same way', async () => {
      await expect(
        offlineStore.write(session(), {
          lines: [],
          updatedAt: '2026-08-22T10:00:00.000Z',
        }),
      ).rejects.toBeInstanceOf(CartStoreUnavailableError);
    });
  });
});
