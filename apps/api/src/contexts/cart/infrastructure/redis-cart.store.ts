import type Redis from 'ioredis';
import { CartStoreUnavailableError } from '../cart-store-unavailable.error';
import type { CartStore, StoredCart } from '../domain/ports/cart-store.port';

const TTL_SECONDS = 604_800;

const keyFor = (sessionId: string): string => `cart:${sessionId}`;

export class RedisCartStore implements CartStore {
  constructor(private readonly redis: Redis) {}

  async read(sessionId: string): Promise<StoredCart | null> {
    const raw = await this.orUnavailable(() =>
      this.redis.get(keyFor(sessionId)),
    );

    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw) as StoredCart;
    } catch {
      return null;
    }
  }

  async write(sessionId: string, cart: StoredCart): Promise<void> {
    await this.orUnavailable(() =>
      this.redis.set(
        keyFor(sessionId),
        JSON.stringify(cart),
        'EX',
        TTL_SECONDS,
      ),
    );
  }

  async clear(sessionId: string): Promise<void> {
    await this.orUnavailable(() => this.redis.del(keyFor(sessionId)));
  }

  async ttlSeconds(sessionId: string): Promise<number> {
    return this.orUnavailable(() => this.redis.ttl(keyFor(sessionId)));
  }

  private async orUnavailable<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (cause) {
      throw new CartStoreUnavailableError(cause);
    }
  }
}
