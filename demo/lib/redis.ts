import Redis from 'ioredis';

declare global {
  var __redis: Redis | undefined;
  var __redisReader: Redis | undefined;
}

export const LIKES_KEY = 'demo:likes';

function createClient(): Redis {
  if (!process.env.REDIS_URL) {
    throw new Error('REDIS_URL environment variable is required');
  }

  return new Redis(process.env.REDIS_URL, {
    connectTimeout: 2000,
    maxRetriesPerRequest: 1,
  });
}

export function getRedis(): Redis {
  globalThis.__redis ??= createClient();
  return globalThis.__redis;
}

export function getReadRedis(): Redis {
  globalThis.__redisReader ??= createClient();
  return globalThis.__redisReader;
}

export function releaseReadRedis(client: Pick<Redis, 'disconnect'>): void {
  client.disconnect();
  if (globalThis.__redisReader === client) {
    globalThis.__redisReader = undefined;
  }
}
