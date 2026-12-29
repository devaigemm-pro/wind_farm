import { supabase } from '@/lib/supabase';
import { fetchInChunks, DEFAULT_CHUNK_SIZE } from '@/utils/chunk';
import { HOIST_CERT_STEPS, HOIST_CERT_CATALOG, HOIST_CERT_BY_CODE, getHoistGroups, getHoistItems } from '@/constants/hoist-certification-steps';
import { HoistCertificationServiceError, PHOTO_BUCKET, type HoistConditionValue, type HoistDetails, type HoistItemNode, type HoistItemRow, type HoistPhoto, type HoistTree } from './types';

/**
 * Report condition of the hoist: manual override, else "no certificado" if any
 * verification (check) failed. "Certificado con observaciones" is set by hand.
 * No-certificado hoists go to the "Anexo II — equipos no certificados" report.
 */
export function hoistCondition(
  details: HoistDetails | null | undefined,
  anyFailed: boolean,
): HoistConditionValue {
  if (details?.condition) return details.condition;
  return anyFailed ? 'no_certificado' : 'certificado';
}

/** Resolve a public URL for a storage path in the public inspection-photos bucket. */
export function publicUrl(storagePath: string | null): string {
  if (!storagePath) return '';
  const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(storagePath);
  return data?.publicUrl ?? '';
}

/** Whether a hoist_cert_photo.metadata marks the photo as selected for the report. */
export function isSelectedForReport(metadata: unknown): boolean {
  let obj: unknown = metadata;
  if (typeof obj === 'string') {
    try {
      obj = JSON.parse(obj);
    } catch {
      return false;
    }
  }
  if (!obj || typeof obj !== 'object') return false;
  return Boolean((obj as Record<string, unknown>).selected_for_report);
}

/** Parse the photos[] value from an item row into an array of raw photo objects. */
export function parsePhotosArray(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value as Record<string, unknown>[];
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as Record<string, unknown>[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

/** Manual position in the report (hoist_cert_photo.metadata.report_order), or null. */
export function reportOrderFromMetadata(metadata: unknown): number | null {
  let obj: unknown = metadata;
  if (typeof obj === 'string') {
    try {
      obj = JSON.parse(obj);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object') return null;
  const v = (obj as Record<string, unknown>).report_order;
  const n = typeof v === 'number' ? v : Number(v);
  return v != null && Number.isFinite(n) ? n : null;
}

/** Map a raw photo object (from the RPC photos[] array) to a HoistPhoto. */
export function mapPhoto(
  raw: Record<string, unknown>,
  hoistItemId: string | null,
  itemCode: string,
  selectedIds: Set<string>,
  reportOrderById?: Map<string, number>,
): HoistPhoto {
  const id = (raw.photo_id as string) ?? '';
  const storagePath = (raw.storage_path as string) ?? '';
  const thumbnailPath = (raw.thumbnail_path as string) ?? null;
  const url = publicUrl(storagePath);
  const thumbnailUrl = thumbnailPath ? publicUrl(thumbnailPath) : url;
  return {
    id,
    hoistItemId,
    itemCode,
    storagePath,
    thumbnailPath,
    filename: (raw.filename as string) ?? '',
    captureOrder: Number(raw.capture_order) || 0,
    capturedAt: (raw.captured_at as string) ?? null,
    hoistSelected: selectedIds.has(id),
    reportOrder: reportOrderById?.get(id) ?? null,
    url,
    thumbnailUrl,
    uploadedBy: null,
  };
}

/**
 * Call get_hoist_cert_items for a campaign and return its item rows. Degrades
 * gracefully to [] when the RPC doesn't exist yet or errors.
 */
export async function fetchItemsForCampaign(campaignId: string): Promise<HoistItemRow[]> {
  try {
    const { data, error } = await supabase.rpc('get_hoist_cert_items', {
      campaign_id_param: campaignId,
    });
    if (error) return [];
    return ((data as unknown[]) ?? []) as HoistItemRow[];
  } catch {
    return [];
  }
}

/**
 * Read hoist_cert_photo.metadata for a set of photo ids and return the set that
 * is selected_for_report. Degrades gracefully to an empty set when the table
 * doesn't exist yet or errors.
 */
export async function fetchPhotoReportMeta(
  photoIds: string[],
): Promise<{ selectedIds: Set<string>; reportOrderById: Map<string, number> }> {
  const selected = new Set<string>();
  const reportOrderById = new Map<string, number>();
  const unique = [...new Set(photoIds.filter(Boolean))];
  if (unique.length === 0) return { selectedIds: selected, reportOrderById };
  try {
    // Chunk the .in('id', ...) query: a single request with hundreds of photo
    // ids overflows the PostgREST URL length limit and is rejected (HTTP 400).
    const rows = await fetchInChunks(unique, DEFAULT_CHUNK_SIZE, async (chunk) => {
      const { data, error } = await supabase
        .from('hoist_cert_photo')
        .select('id, metadata')
        .in('id', chunk);
      if (error) throw error;
      return ((data as unknown[]) ?? []) as Record<string, unknown>[];
    });
    for (const r of rows) {
      if (isSelectedForReport(r.metadata)) selected.add(r.id as string);
      const order = reportOrderFromMetadata(r.metadata);
      if (order != null) reportOrderById.set(r.id as string, order);
    }
  } catch {
    /* table may not exist yet → treat all as unselected */
  }
  return { selectedIds: selected, reportOrderById };
}

export async function fetchSelectedPhotoIds(photoIds: string[]): Promise<Set<string>> {
  return (await fetchPhotoReportMeta(photoIds)).selectedIds;
}

/** Resolve the REAL uploader's name per photo id (batched) via the get_hoist_photo_uploaders RPC. */
export async function fetchUploaderByPhotoId(photoIds: string[]): Promise<Map<string, string>> {
  const byId = new Map<string, string>();
  const unique = [...new Set(photoIds.filter(Boolean))];
  if (unique.length === 0) return byId;
  try {
    const rows = await fetchInChunks(unique, DEFAULT_CHUNK_SIZE, async (chunk) => {
      const { data, error } = await supabase.rpc('get_hoist_photo_uploaders', { photo_ids: chunk });
      if (error) throw new HoistCertificationServiceError(error.message, error.code);
      return ((data as unknown[]) ?? []) as Record<string, unknown>[];
    });
    for (const r of rows) {
      const id = r.photo_id as string;
      const name = (r.uploader_name as string) ?? '';
      if (id && name) byId.set(id, name);
    }
  } catch {
    // RPC not deployed yet / transient error: the label just shows "—".
  }
  return byId;
}

/** Walk the tree and set `uploadedBy` on every photo found in any `photos` array. */
export function applyUploaders(node: unknown, uploaderById: Map<string, string>): void {
  if (Array.isArray(node)) {
    for (const n of node) applyUploaders(n, uploaderById);
    return;
  }
  if (!node || typeof node !== 'object') return;
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key === 'photos' && Array.isArray(value)) {
      for (const p of value as { id: string; uploadedBy: string | null }[]) {
        p.uploadedBy = uploaderById.get(p.id) ?? null;
      }
    } else if (value && typeof value === 'object') {
      applyUploaders(value, uploaderById);
    }
  }
}

/** Collect all photo ids present across the item rows. */
export function collectPhotoIds(itemRows: HoistItemRow[]): string[] {
  const ids: string[] = [];
  for (const item of itemRows) {
    for (const p of parsePhotosArray(item.photos)) {
      const id = p.photo_id as string | undefined;
      if (id) ids.push(id);
    }
  }
  return ids;
}

/** Normalize the raw `passed` value (boolean | null | string) to boolean|null. */
export function normalizePassed(value: unknown): boolean | null {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return null;
}

/** Normalize the raw measurement value to number|string|null. */
export function normalizeMeasurement(value: unknown): number | string | null {
  if (value == null || value === '') return null;
  if (typeof value === 'number') return value;
  const n = Number(value);
  return Number.isFinite(n) ? n : String(value);
}

/**
 * Build a typed item node for a catalog item entry, filling in state (photos,
 * passed, measurement) from the RPC rows keyed by item_code. Catalog-only (no
 * data) → empty item.
 */
export function buildItemNode(
  code: string,
  rowsByCode: Map<string, HoistItemRow>,
  selectedIds: Set<string>,
  reportOrderById?: Map<string, number>,
): HoistItemNode {
  const entry = HOIST_CERT_BY_CODE[code]!;
  const row = rowsByCode.get(code);
  const itemId = (row?.hoist_item_id as string) ?? null;
  const photos = row
    ? parsePhotosArray(row.photos)
        .map((p) => mapPhoto(p, itemId, code, selectedIds, reportOrderById))
        .sort((a, b) => a.captureOrder - b.captureOrder)
    : [];
  return {
    itemId,
    itemCode: code,
    itemLabel: (row?.item_label as string) || entry.labelEs,
    // Catalog item type is authoritative; RPC item_type is advisory only.
    itemType: entry.itemType ?? 'photo',
    sortOrder: entry.sortOrder,
    passed: normalizePassed(row?.passed),
    measurementValue: normalizeMeasurement(row?.measurement_value),
    measurementUnit: (row?.measurement_unit as string) ?? null,
    photos,
  };
}

/**
 * Build the full hoist-certification tree from the FIXED catalog, merging in any
 * data the RPC returned (keyed by item_code). When the RPC returns nothing (not
 * shipped yet / no data), the tree is the empty catalog skeleton — the exact
 * graceful-degradation analog of cleaning's empty zone catalog.
 */
export function buildTree(
  itemRows: HoistItemRow[],
  selectedIds: Set<string>,
  reportOrderById?: Map<string, number>,
): HoistTree {
  const rowsByCode = new Map<string, HoistItemRow>();
  for (const row of itemRows) {
    const code = (row.item_code as string) ?? '';
    if (code) rowsByCode.set(code, row);
  }

  return HOIST_CERT_STEPS.map((step) => {
    const groups = getHoistGroups(step.code);
    if (groups.length > 0) {
      // Step with sub-groups: build each group's items.
      return {
        stepCode: step.code,
        stepLabel: step.labelEs,
        sortOrder: step.sortOrder,
        hasGroups: true,
        // Items hanging directly from the step (shown BEFORE its sub-groups).
        items: getHoistItems(step.code).map((it) =>
          buildItemNode(it.code, rowsByCode, selectedIds, reportOrderById),
        ),
        groups: groups.map((g) => ({
          groupCode: g.code,
          groupLabel: g.labelEs,
          sortOrder: g.sortOrder,
          items: getHoistItems(g.code).map((it) =>
            buildItemNode(it.code, rowsByCode, selectedIds, reportOrderById),
          ),
        })),
      };
    }
    // Step with items directly.
    return {
      stepCode: step.code,
      stepLabel: step.labelEs,
      sortOrder: step.sortOrder,
      hasGroups: false,
      items: getHoistItems(step.code).map((it) =>
        buildItemNode(it.code, rowsByCode, selectedIds, reportOrderById),
      ),
      groups: [],
    };
  });
}

/** Flatten a tree into all its typed item nodes (where photos/state live). */
export function allItems(tree: HoistTree): HoistItemNode[] {
  const items: HoistItemNode[] = [];
  for (const step of tree) {
    for (const it of step.items) items.push(it);
    for (const g of step.groups) {
      for (const it of g.items) items.push(it);
    }
  }
  return items;
}

/** Whether an item carries any captured data (photos, a check result, or a measurement). */
/**
 * An item "has its data" according to its type: a photo item needs a photo, a
 * verification needs cumple/no cumple, a measurement needs a value. Photos on
 * verification/measurement items don't count (they are not shown).
 */
export function itemHasData(item: HoistItemNode): boolean {
  if (item.itemType === 'photo') return item.photos.length > 0;
  if (item.itemType === 'check') return item.passed !== null;
  return item.measurementValue !== null && String(item.measurementValue).trim() !== '';
}

/**
 * Brake clearance items: the hoist has one brake or the other, so ONE of them
 * with a value is enough for the turbine to be complete (counted as one item).
 */
export const HOIST_BRAKE_ALTERNATIVES = ['freno_holgura_020_050', 'freno_holgura_050_100'];

/**
 * Completeness of a turbine's certification: every catalog item must have data
 * (photo ≥1, check cumple/no cumple, measurement value), except the brake pair
 * where one is enough. `missing` = catalog codes still without data (for the
 * brake pair, both codes when neither has data).
 */
export function hoistCompleteness(hasData: (code: string) => boolean): {
  done: number;
  total: number;
  complete: boolean;
  missing: string[];
} {
  const codes = HOIST_CERT_CATALOG.filter((e) => e.isItem).map((e) => e.code);
  const brake = codes.filter((c) => HOIST_BRAKE_ALTERNATIVES.includes(c));
  const others = codes.filter((c) => !HOIST_BRAKE_ALTERNATIVES.includes(c));
  const missing = others.filter((c) => !hasData(c));
  const brakeOk = brake.length === 0 || brake.some(hasData);
  if (!brakeOk) missing.push(...brake);
  const total = others.length + (brake.length ? 1 : 0);
  const done = others.length - others.filter((c) => !hasData(c)).length + (brake.length && brakeOk ? 1 : 0);
  return { done, total, complete: done === total, missing };
}

/** Completeness of a loaded tree (same rule as the campaign list). */
export function hoistTreeCompleteness(tree: HoistTree) {
  const byCode = new Map<string, HoistItemNode>();
  for (const st of tree) for (const it of [...st.items, ...st.groups.flatMap((g) => g.items)]) byCode.set(it.itemCode, it);
  return hoistCompleteness((code) => {
    const it = byCode.get(code);
    return !!it && itemHasData(it);
  });
}
