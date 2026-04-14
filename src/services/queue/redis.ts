import IORedis from "ioredis";

declare global {
  var __sharedRedisConnection: IORedis | undefined;
}

const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";

export const redisConnection =
  globalThis.__sharedRedisConnection ??
  (globalThis.__sharedRedisConnection = new IORedis(redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  }));
