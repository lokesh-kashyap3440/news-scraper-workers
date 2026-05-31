import type { Env, Article } from "../types";

const DEFAULT_TTL = 600; // 10 minutes in seconds

// In-memory cache for single request (Workers are stateless between requests)
// KV is used for persistence across requests
const memoryCache = new Map<string, { data: unknown; expiry: number }>();

export async function cacheSet(
  env: Env,
  key: string,
  value: unknown,
  ttl: number = DEFAULT_TTL
): Promise<void> {
  const expiry = Date.now() + ttl * 1000;

  // Always set in memory for current request
  memoryCache.set(key, { data: value, expiry });

  // Also persist to KV if available
  if (env.CACHE) {
    try {
      await env.CACHE.put(key, JSON.stringify(value), {
        expirationTtl: ttl,
      });
    } catch (error) {
      console.error("KV write error:", error);
    }
  }
}

export async function cacheGet<T>(
  env: Env,
  key: string
): Promise<T | undefined> {
  // Check memory cache first
  const memEntry = memoryCache.get(key);
  if (memEntry && memEntry.expiry > Date.now()) {
    return memEntry.data as T;
  }

  // Fall back to KV
  if (env.CACHE) {
    try {
      const kvValue = await env.CACHE.get(key);
      if (kvValue) {
        const parsed = JSON.parse(kvValue) as T;
        // Populate memory cache
        memoryCache.set(key, {
          data: parsed,
          expiry: Date.now() + DEFAULT_TTL * 1000,
        });
        return parsed;
      }
    } catch (error) {
      console.error("KV read error:", error);
    }
  }

  return undefined;
}

export async function cacheGetAll(env: Env): Promise<Article[]> {
  const allArticles: Article[] = [];

  // Collect from memory cache
  for (const [key, entry] of memoryCache.entries()) {
    if (entry.expiry > Date.now() && Array.isArray(entry.data)) {
      allArticles.push(...(entry.data as Article[]));
    }
  }

  // Also collect from KV if available
  if (env.CACHE && allArticles.length === 0) {
    try {
      const list = await env.CACHE.list();
      for (const key of list.keys) {
        const value = await env.CACHE.get(key.name);
        if (value) {
          const parsed = JSON.parse(value);
          if (Array.isArray(parsed)) {
            allArticles.push(...parsed);
          }
        }
      }
    } catch (error) {
      console.error("KV list error:", error);
    }
  }

  return allArticles;
}

export async function cacheGetStats(env: Env): Promise<Record<string, unknown>> {
  const keys: string[] = [];
  let totalArticles = 0;
  const breakdown: Record<string, number> = {};

  // From memory cache
  for (const [key, entry] of memoryCache.entries()) {
    if (entry.expiry > Date.now()) {
      keys.push(key);
      const count = Array.isArray(entry.data) ? entry.data.length : 1;
      breakdown[key] = count;
      totalArticles += count;
    }
  }

  // From KV
  if (env.CACHE) {
    try {
      const list = await env.CACHE.list();
      for (const key of list.keys) {
        if (!keys.includes(key.name)) {
          keys.push(key.name);
          const value = await env.CACHE.get(key.name);
          if (value) {
            const parsed = JSON.parse(value);
            const count = Array.isArray(parsed) ? parsed.length : 1;
            breakdown[key.name] = count;
            totalArticles += count;
          }
        }
      }
    } catch (error) {
      console.error("KV stats error:", error);
    }
  }

  return {
    total_keys: keys.length,
    total_articles: totalArticles,
    keys,
    breakdown,
    has_kv: !!env.CACHE,
  };
}