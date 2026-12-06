import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import { logger } from "./logger";

const redisUrl = process.env.REDIS_URL;

export const redis = redisUrl
  ? new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 1500,
      retryStrategy: (attempt) => Math.min(attempt * 1000, 10_000),
    })
  : null;

if (redis) {
  redis.on("error", (error) => {
    logger.warn({ err: error }, "Redis error; falling back to database locks");
  });
  redis
    .connect()
    .catch((error) => logger.warn({ err: error }, "Redis unavailable; using database locks only"));
}

export class PortLockBusyError extends Error {
  constructor() {
    super("PORT_LOCKED");
    this.name = "PortLockBusyError";
  }
}

const releaseScript =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";

/**
 * Fast distributed guard around a critical section. PostgreSQL remains the
 * source of truth; if Redis is unavailable or errors we continue and rely on
 * the database transaction/conditional update.
 */
export async function withPortLock<T>(
  key: string,
  ttlMs: number,
  fn: () => Promise<T>,
): Promise<T> {
  if (!redis) return fn();

  const token = randomUUID();
  let acquired: string | null = null;
  try {
    acquired = await redis.set(key, token, "PX", ttlMs, "NX");
  } catch (error) {
    logger.warn({ err: error, key }, "Redis lock unavailable; continuing with database lock");
    return fn();
  }

  if (acquired !== "OK") throw new PortLockBusyError();

  try {
    return await fn();
  } finally {
    try {
      await redis.eval(releaseScript, 1, key, token);
    } catch {
      // The lock expires on its own; never fail the business operation here.
    }
  }
}
