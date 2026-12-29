import { type RepairPdfContext } from './types';
import { fetchRepairData } from './fetchData';

// ─── In-memory caches (per browser tab) ──────────────────────────────────────
// Generating a report used to re-query the whole campaign and re-download and
// re-compress every image each time. While the user stays on the repair
// screen the data is reused; RepairWorkflow clears the cache on mount and after
// every successful edit (clearRepairReportCache) so a report never shows stale
// data. Images are cached by URL (same URL = same bytes).
export const repairDataCache = new Map<string, Promise<RepairPdfContext>>();

export const imageCache = new Map<string, Promise<string | null>>();

/** Drop cached report data (all campaigns, or one). Images stay cached. */
export function clearRepairReportCache(campaignId?: string): void {
  if (campaignId) repairDataCache.delete(campaignId);
  else repairDataCache.clear();
}

export function getRepairDataCached(campaignId: string): Promise<RepairPdfContext> {
  let p = repairDataCache.get(campaignId);
  if (!p) {
    p = fetchRepairData(campaignId);
    repairDataCache.set(campaignId, p);
    // Never keep a failed load.
    p.catch(() => repairDataCache.delete(campaignId));
  }
  return p;
}

export function loadImageAsBase64(url: string): Promise<string | null> {
  if (!url) return Promise.resolve(null);
  // Cache key without the signed-URL token (it changes per request).
  const key = url.split('?')[0] ?? url;
  let p = imageCache.get(key);
  if (!p) {
    p = loadImageAsBase64Uncached(url);
    imageCache.set(key, p);
    p.then((v) => {
      if (v == null) imageCache.delete(key); // retry failed images next time
    });
  }
  return p;
}

/**
 * Warm the image cache in parallel (bounded) BEFORE rendering, so the PDF
 * builder never waits on network/decode image by image. Same pipeline and same
 * resize/JPEG params as before (loadImageAsBase64), so quality is unchanged.
 */
export async function prefetchImages(urls: string[], concurrency = 8): Promise<void> {
  const queue = [...new Set(urls.filter(Boolean))];
  const worker = async () => {
    while (queue.length > 0) {
      const u = queue.shift();
      if (u) await loadImageAsBase64(u);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
}

export async function loadImageAsBase64Uncached(url: string): Promise<string | null> {
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();

    // Assets estáticos livianos (blade_design.png, logo, svg): devolver dataURL
    // crudo para preservar el PNG/SVG original. Solo las FOTOS de defectos
    // (JPEG pesados desde storage) se comprimen.
    const lower = url.toLowerCase().split('?')[0] ?? '';
    if (lower.endsWith('.png') || lower.endsWith('.svg')) {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    }

    // Redimensionar + comprimir vía canvas (igual que inspección) para que el
    // PDF no exceda el límite de subida de Supabase (evita 413 Payload Too Large).
    return await new Promise<string | null>((resolve) => {
      const timeout = setTimeout(() => resolve(null), 8000);
      const img = new Image();
      const blobUrl = URL.createObjectURL(blob);
      img.onload = () => {
        clearTimeout(timeout);
        try {
          const MAX_W = 1200,
            MAX_H = 900;
          let w = img.naturalWidth,
            h = img.naturalHeight;
          if (w > MAX_W) {
            h = Math.round(h * (MAX_W / w));
            w = MAX_W;
          }
          if (h > MAX_H) {
            w = Math.round(w * (MAX_H / h));
            h = MAX_H;
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(blobUrl);
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          URL.revokeObjectURL(blobUrl);
          resolve(dataUrl);
        } catch {
          URL.revokeObjectURL(blobUrl);
          resolve(null);
        }
      };
      img.onerror = () => {
        clearTimeout(timeout);
        URL.revokeObjectURL(blobUrl);
        resolve(null);
      };
      img.src = blobUrl;
    });
  } catch {
    return null;
  }
}
