import Redis from "ioredis";
import { env } from "./env";
import { logger } from "./logger";

let redisClient: Redis | null = null;
let initialized = false;

export function getRedisClient(): Redis | null {
  if (initialized) return redisClient;
  initialized = true;

  const url = env.REDIS_URL?.trim();
  if (!url) {
    logger.info("REDIS_URL not configured — using MongoDB worker & direct reads");
    return null;
  }

  const useTls = url.startsWith("rediss://");
  const client = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    retryStrategy(times) {
      if (times > 3) return null;
      return Math.min(times * 300, 1500);
    },
    ...(useTls ? { tls: { rejectUnauthorized: true } } : {}),
  });

  client.on("error", (err) => {
    logger.warn({ err: err.message }, "Redis connection warning");
  });

  client.on("ready", () => {
    logger.info({ tls: useTls }, "Redis connected");
  });

  redisClient = client;
  return redisClient;
}

export async function connectRedis(): Promise<void> {
  const client = getRedisClient();
  if (!client) return;
  try {
    await client.connect();
  } catch (err) {
    logger.warn({ err }, "Redis unavailable at startup");
  }
}

export async function pingRedis(): Promise<"up" | "down" | "disabled"> {
  const client = getRedisClient();
  if (!client) return "disabled";
  try {
    const pong = await client.ping();
    return pong === "PONG" ? "up" : "down";
  } catch {
    return "down";
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const client = getRedisClient();
  if (!client || client.status !== "ready") return null;
  try {
    const raw = await client.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds = 30): Promise<void> {
  const client = getRedisClient();
  if (!client || client.status !== "ready") return;
  try {
    await client.set(key, JSON.stringify(value), "EX", ttlSeconds);
  } catch {
    // Non-fatal
  }
}

export async function cacheDeleteByPrefix(prefix: string): Promise<void> {
  const client = getRedisClient();
  if (!client || client.status !== "ready") return;
  try {
    const keys = await client.keys(`${prefix}*`);
    if (keys.length > 0) await client.del(...keys);
  } catch {
    // Non-fatal
  }
}

export async function closeRedis(): Promise<void> {
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    }
    redisClient = null;
    initialized = false;
  }
}

