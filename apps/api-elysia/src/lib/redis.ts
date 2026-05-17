import Redis from 'ioredis';
import { env } from './env';

let redisClient: Redis | null = null;
let disabled = false;

export function getRedisClient() {
  if (disabled || !env.redisUrl) return null;
  if (redisClient) return redisClient;
  try {
    redisClient = new Redis(env.redisUrl, {
      maxRetriesPerRequest: 1,
      enableReadyCheck: true,
      lazyConnect: true,
      connectTimeout: 3000,
    });
    redisClient.on('error', () => {
      // 保持静默降级，避免日志风暴
    });
    return redisClient;
  } catch {
    disabled = true;
    return null;
  }
}

export function buildSessionCacheKey(token: string) {
  return `${env.redisSessionPrefix}${token}`;
}

export function buildUserActiveSessionKey(userId: number) {
  return `${env.redisActiveSessionPrefix}${userId}`;
}
