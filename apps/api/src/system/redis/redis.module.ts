import {
  Global,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis, { type RedisOptions } from 'ioredis';

export const REDIS = Symbol('REDIS');

const reasonOf = (error: Error & { code?: string }): string =>
  error.message || error.code || error.name;

export const createRedisClient = (
  url: string,
  options: RedisOptions = {},
): Redis => {
  const logger = new Logger('Redis');
  const client = new Redis(url, {
    maxRetriesPerRequest: 2,
    lazyConnect: false,
    ...options,
  });

  client.on('error', (error: Error) => {
    logger.error(`redis is unreachable: ${reasonOf(error)}`);
  });

  return client;
};

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        createRedisClient(config.getOrThrow<string>('REDIS_URL')),
    },
  ],
  exports: [REDIS],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    await this.redis.quit();
  }
}
