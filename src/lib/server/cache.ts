/**
 * Cache layer. Uses Upstash Redis when UPSTASH_REDIS_REST_URL/TOKEN are set,
 * otherwise a bounded in-process memory store (local development and tests).
 */
import { Redis } from "@upstash/redis";

const KEY_PREFIX = "badgecraft:";
const MEMORY_LIMIT = 5000;
const MEMORY_MAX_VALUE = 200_000;

interface MemoryEntry {
  value: string;
  expiresAt: number; // Infinity = no expiry
}

type MemoryStore = Map<string, MemoryEntry>;

interface CacheGlobal {
  __badgecraftMemory?: MemoryStore;
  __badgecraftRedis?: { url: string; token: string; client: Redis } | null;
  __badgecraftInflight?: Map<string, Promise<unknown>>;
}

const g = globalThis as unknown as CacheGlobal;

function memory(): MemoryStore {
  if (!g.__badgecraftMemory) g.__badgecraftMemory = new Map();
  return g.__badgecraftMemory;
}

export function resetMemoryCache(): void {
  memory().clear();
}

function inflight(): Map<string, Promise<unknown>> {
  if (!g.__badgecraftInflight) g.__badgecraftInflight = new Map();
  return g.__badgecraftInflight;
}

function redis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  if (g.__badgecraftRedis && g.__badgecraftRedis.url === url && g.__badgecraftRedis.token === token) {
    return g.__badgecraftRedis.client;
  }
  try {
    const client = new Redis({ url, token, enableTelemetry: false });
    g.__badgecraftRedis = { url, token, client };
    return client;
  } catch {
    return null;
  }
}

export function cacheBackend(): "redis" | "memory" {
  return redis() ? "redis" : "memory";
}

// ---------------------------------------------------------------------------
// Raw string storage (counters, flags)
// ---------------------------------------------------------------------------

function memGet(key: string): string | null {
  const store = memory();
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAt !== Infinity && entry.expiresAt <= Date.now()) {
    store.delete(key);
    return null;
  }
  return entry.value;
}

function memSet(key: string, value: string, ttlSeconds: number): void {
  const store = memory();
  if (store.size >= MEMORY_LIMIT && !store.has(key)) {
    const oldest = store.keys().next().value;
    if (oldest !== undefined) store.delete(oldest);
  }
  const expiresAt = ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : Infinity;
  store.set(key, { value, expiresAt });
}

export async function rawGet(key: string): Promise<string | null> {
  const full = KEY_PREFIX + key;
  const client = redis();
  if (client) {
    try {
      const value = await client.get<string>(full);
      if (value === null || value === undefined) return null;
      return typeof value === "string" ? value : JSON.stringify(value);
    } catch {
      // fall back to memory
    }
  }
  return memGet(full);
}

export async function rawSet(key: string, value: string, ttlSeconds = 0): Promise<void> {
  if (value.length > MEMORY_MAX_VALUE) throw new Error("Cache value too large");
  const full = KEY_PREFIX + key;
  const client = redis();
  if (client) {
    try {
      if (ttlSeconds > 0) await client.set(full, value, { ex: ttlSeconds });
      else await client.set(full, value);
      return;
    } catch {
      // fall back to memory
    }
  }
  memSet(full, value, ttlSeconds);
}

export async function rawDelete(key: string): Promise<void> {
  const full = KEY_PREFIX + key;
  const client = redis();
  if (client) {
    try {
      await client.del(full);
    } catch {
      // ignore
    }
  }
  memory().delete(full);
}

export async function rawIncrBy(key: string, delta: number): Promise<number> {
  const full = KEY_PREFIX + key;
  const client = redis();
  if (client) {
    try {
      const result = await client.incrby(full, delta);
      return typeof result === "number" ? result : Number(result);
    } catch {
      // fall back to memory
    }
  }
  const current = Number(memGet(full) ?? "0");
  const next = (Number.isFinite(current) ? current : 0) + delta;
  const existing = memory().get(full);
  memSet(full, String(next), 0);
  if (existing && existing.expiresAt !== Infinity) {
    const entry = memory().get(full);
    if (entry) entry.expiresAt = existing.expiresAt;
  }
  return next;
}

/** Fixed-window counter used by the rate limiter. */
export async function cacheIncrWindow(key: string, windowSeconds: number): Promise<number> {
  const full = KEY_PREFIX + key;
  const client = redis();
  if (client) {
    try {
      const count = await client.incr(full);
      if (count === 1) await client.expire(full, windowSeconds);
      return typeof count === "number" ? count : Number(count);
    } catch {
      // fall back to memory
    }
  }
  const existing = memGet(full);
  const next = (existing ? Number(existing) || 0 : 0) + 1;
  if (!existing) memSet(full, String(next), windowSeconds);
  else {
    const entry = memory().get(full);
    if (entry) entry.value = String(next);
  }
  return next;
}

// ---------------------------------------------------------------------------
// JSON values with fresh + stale windows
// ---------------------------------------------------------------------------

interface Envelope<T> {
  v: T;
  f: number; // fresh until (ms)
  s: number; // stale until (ms)
}

export async function cacheGet<T>(key: string, options: { allowStale?: boolean } = {}): Promise<T | null> {
  const full = KEY_PREFIX + key;
  let raw: string | null = null;
  const client = redis();
  if (client) {
    try {
      const value = await client.get<unknown>(full);
      if (value !== null && value !== undefined) raw = typeof value === "string" ? value : JSON.stringify(value);
    } catch {
      raw = memGet(full);
    }
  } else {
    raw = memGet(full);
  }
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as Envelope<T>;
    if (typeof parsed.f !== "number" || typeof parsed.s !== "number") return null;
    const now = Date.now();
    if (now <= parsed.f || (options.allowStale && now <= parsed.s)) return parsed.v;
    return null;
  } catch {
    return null;
  }
}

export async function cacheSet<T>(key: string, value: T, ttlSeconds: number, staleSeconds = 0): Promise<void> {
  const now = Date.now();
  const envelope: Envelope<T> = {
    v: value,
    f: now + ttlSeconds * 1000,
    s: now + (ttlSeconds + staleSeconds) * 1000,
  };
  const raw = JSON.stringify(envelope);
  if (raw.length > MEMORY_MAX_VALUE) return;
  const full = KEY_PREFIX + key;
  const ttl = ttlSeconds + staleSeconds + 5;
  const client = redis();
  if (client) {
    try {
      await client.set(full, raw, { ex: ttl });
      return;
    } catch {
      // fall back to memory
    }
  }
  memSet(full, raw, ttl);
}

export async function cacheDelete(key: string): Promise<void> {
  await rawDelete(key);
}

/**
 * Cache-aside helper with request coalescing and stale-on-error.
 * Concurrent callers for the same key share one upstream request.
 */
export async function cachedFetch<T>(
  key: string,
  ttlSeconds: number,
  staleSeconds: number,
  loader: () => Promise<T>,
): Promise<T> {
  const fresh = await cacheGet<T>(key);
  if (fresh !== null) return fresh;

  const pending = inflight().get(key);
  if (pending) return pending as Promise<T>;

  const stale = await cacheGet<T>(key, { allowStale: true });
  const task = (async () => {
    try {
      const value = await loader();
      await cacheSet(key, value, ttlSeconds, staleSeconds);
      return value;
    } catch (error) {
      if (stale !== null) return stale;
      throw error;
    }
  })();

  inflight().set(key, task);
  try {
    return await task;
  } finally {
    inflight().delete(key);
  }
}

/** Small helper for cache keys. */
export function cacheKey(...parts: Array<string | number>): string {
  return parts.join(":");
}
