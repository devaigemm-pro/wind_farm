/**
 * Per-report image session. Report builders used to download and compress every
 * photo one at a time while drawing each page (latency-bound: ~0.5-1 s/photo).
 * A session lets the generator warm all photos in parallel (bounded) BEFORE
 * rendering; the render code keeps calling the same loader and gets the
 * already-loaded result. The loader itself (resize / JPEG params) is untouched,
 * so image quality is identical. The cache lives only for one generation.
 */
export interface ImageSession<V> {
  load(url: string): Promise<V | null>;
  prefetch(urls: string[], concurrency?: number): Promise<void>;
}

export function createImageSession<V>(loader: (url: string) => Promise<V | null>): ImageSession<V> {
  const cache = new Map<string, Promise<V | null>>();
  const load = (url: string) => {
    if (!url) return Promise.resolve(null);
    let p = cache.get(url);
    if (!p) {
      p = loader(url).catch(() => null);
      cache.set(url, p);
    }
    return p;
  };
  const prefetch = async (urls: string[], concurrency = 8) => {
    const queue = [...new Set(urls.filter(Boolean))];
    const worker = async () => {
      while (queue.length > 0) {
        const u = queue.shift();
        if (u) await load(u);
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
  };
  return { load, prefetch };
}

/** Run `fn` over items with bounded concurrency (order of completion not guaranteed). */
export async function runPool<T>(items: T[], fn: (item: T) => Promise<void>, concurrency = 8): Promise<void> {
  const queue = [...items];
  const worker = async () => {
    while (queue.length > 0) {
      const it = queue.shift();
      if (it !== undefined) await fn(it);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
}
