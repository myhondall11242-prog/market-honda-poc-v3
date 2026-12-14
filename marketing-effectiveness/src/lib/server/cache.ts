// Simple server-side in-memory TTL cache for shared Databricks SQL lookups.

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const globalForCache = globalThis as unknown as {
  __databricksCache?: Map<string, CacheEntry<unknown>>;
  __databricksInflight?: Map<string, Promise<unknown>>;
};

const cacheStore = globalForCache.__databricksCache ?? (globalForCache.__databricksCache = new Map());
const inflightStore = globalForCache.__databricksInflight ?? (globalForCache.__databricksInflight = new Map());

export function getCacheTtlMs(): number {
  const sec = Number(process.env.CACHE_TTL_SECONDS ?? "300");
  return Number.isFinite(sec) && sec > 0 ? sec * 1000 : 0;
}

export async function cached<T>(key: string, loader: () => Promise<T>, ttlMs = getCacheTtlMs()): Promise<T> {
  if (ttlMs <= 0) return loader();

  const now = Date.now();
  const hit = cacheStore.get(key) as CacheEntry<T> | undefined;
  if (hit && hit.expiresAt > now) {
    return hit.value;
  }

  const inflight = inflightStore.get(key) as Promise<T> | undefined;
  if (inflight) return inflight;

  const promise = loader()
    .then((value) => {
      cacheStore.set(key, { value, expiresAt: Date.now() + ttlMs });
      inflightStore.delete(key);
      return value;
    })
    .catch((err) => {
      inflightStore.delete(key);
      throw err;
    });

  inflightStore.set(key, promise);
  return promise;
}
