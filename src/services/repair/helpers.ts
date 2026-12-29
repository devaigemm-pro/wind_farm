import { supabase } from '@/lib/supabase';
import { OPTIONAL_GROUP_HEADERS, REPAIR_STAGE_CATALOG, SAN_PEDRO_V2_BY_CODE, isSanPedroStage, isSanPedroV2 } from '@/constants/repair-stages';
import { fetchInChunks, DEFAULT_CHUNK_SIZE } from '@/utils/chunk';
import { PHOTO_BUCKET, RepairServiceError, type RepairBladeInfo, type RepairForQuoteRow, type RepairPhoto, type RepairStageFlags, type RepairStageNode, type RepairStageRow } from './types';

/** Safe number parse → null when absent/blank/NaN. */
export function numOrNull(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  return isNaN(n) ? null : n;
}

// Imported photos (from spreadsheet/drone imports) live under
// `inspection-imports/...` in the PRIVATE 'asset-documents' bucket and require a
// SIGNED url. Native repair photos live under repairs/... in the PUBLIC
// 'inspection-photos' bucket and resolve to a public url. See the same bucket
// split in drone-upload.service.ts (getPhotoUrl) and useInspectionPhotos.ts.
export const IMPORT_PATH_PREFIX = 'inspection-imports/';

export const IMPORT_BUCKET = 'asset-documents';

export const SIGNED_URL_TTL_SECONDS = 3600;

/** Whether a storage path belongs to the private imports bucket (needs signing). */
export function isImportedPath(storagePath: string | null): boolean {
  return !!storagePath && storagePath.startsWith(IMPORT_PATH_PREFIX);
}

/** Resolve a public URL for a storage path in the public inspection-photos bucket. */
export function publicUrl(storagePath: string | null): string {
  if (!storagePath) return '';
  const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(storagePath);
  return data?.publicUrl ?? '';
}

/**
 * Batch-resolve SIGNED urls for imported photos living in the private
 * 'asset-documents' bucket, keyed by storage path. One call for all paths
 * (same pattern as defects.service.ts createSignedUrls). Paths that aren't
 * imported are ignored by the caller (they use the public URL instead).
 */
export async function resolveImportedSignedUrls(
  paths: (string | null)[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = [...new Set(paths.filter(isImportedPath))] as string[];
  if (unique.length === 0) return map;

  const { data } = await supabase.storage
    .from(IMPORT_BUCKET)
    .createSignedUrls(unique, SIGNED_URL_TTL_SECONDS);

  for (const item of data ?? []) {
    if (item.signedUrl && !item.error && item.path) {
      map.set(item.path, item.signedUrl);
    }
  }
  return map;
}

/**
 * Patch the url/thumbnailUrl of imported photos in a stage tree using a
 * previously-resolved storagePath → signed URL map. Native (non-imported)
 * photos keep the public URL already set by mapPhoto.
 */
export function applySignedUrlsToStages(
  stages: RepairStageNode[],
  signedByPath: Map<string, string>,
): void {
  for (const stage of stages) {
    for (const photo of stage.photos) {
      if (isImportedPath(photo.storagePath)) {
        photo.url = signedByPath.get(photo.storagePath) ?? '';
      }
      if (isImportedPath(photo.thumbnailPath)) {
        photo.thumbnailUrl = signedByPath.get(photo.thumbnailPath!) ?? photo.url;
      } else if (!photo.thumbnailPath && isImportedPath(photo.storagePath)) {
        // Imported photo with no separate thumbnail → fall back to the signed full URL.
        photo.thumbnailUrl = photo.url;
      }
    }
  }
}

/** Whether a repair_photo.metadata marks the photo as selected for the report. */
export function isSelectedForReport(metadata: unknown): boolean {
  if (!metadata || typeof metadata !== 'object') return false;
  return Boolean((metadata as Record<string, unknown>).selected_for_report);
}

/** Manual position in the report (repair_photo.metadata.report_order), or null. */
export function reportOrderFromMetadata(metadata: unknown): number | null {
  if (!metadata || typeof metadata !== 'object') return null;
  const v = (metadata as Record<string, unknown>).report_order;
  const n = typeof v === 'number' ? v : Number(v);
  return v != null && Number.isFinite(n) ? n : null;
}

/**
 * Call get_repairs_for_quote and return its rows. Empty array when no quote.
 */
export async function fetchRepairsForQuote(quoteId: string | null): Promise<RepairForQuoteRow[]> {
  if (!quoteId) return [];
  const { data, error } = await supabase.rpc('get_repairs_for_quote', { quote_id_param: quoteId });
  if (error) throw new RepairServiceError(error.message, error.code);
  return ((data as unknown[]) ?? []) as RepairForQuoteRow[];
}

export const BLADE_LETTERS: Record<number, string> = { 1: 'A', 2: 'B', 3: 'C' };

/**
 * Resolve the real blade position and the per-blade correlative (A1/A2/B1)
 * directly for a set of defect ids, matching the Analyze step's numbering.
 *
 * Chain: defect.inspection_id → inspection.blade_id → blade.position (1/2/3 = A/B/C).
 * The correlative is a per-blade sequential index; defects within a blade are
 * ordered by their creation time to match the Analyze annotation order.
 *
 * Unlike resolveBladeInfoByRepair, this keys the result by defect_id, so it
 * works for ALL defects of a campaign (including those without a repair yet).
 */
export async function resolveBladeInfoByDefect(
  defectIds: string[],
): Promise<Map<string, RepairBladeInfo>> {
  const result = new Map<string, RepairBladeInfo>();
  const unique = [...new Set(defectIds.filter(Boolean))];
  if (unique.length === 0) return result;

  // 1. Load the defects (with inspection + creation order). Chunked to keep the
  //    .in('id', ...) request under the PostgREST URL length limit.
  const defectRows = await fetchInChunks(unique, DEFAULT_CHUNK_SIZE, async (chunk) => {
    const { data } = await supabase
      .from('defect')
      .select('id, inspection_id, created_at')
      .in('id', chunk);
    return ((data as unknown[]) ?? []) as Record<string, unknown>[];
  });

  const inspectionByDefect = new Map<string, string>();
  const createdAtByDefect = new Map<string, string>();
  const inspectionIds = new Set<string>();
  for (const dr of (defectRows as unknown[]) ?? []) {
    const r = dr as Record<string, unknown>;
    const id = r.id as string;
    const inspId = (r.inspection_id as string) ?? '';
    inspectionByDefect.set(id, inspId);
    createdAtByDefect.set(id, (r.created_at as string) ?? '');
    if (inspId) inspectionIds.add(inspId);
  }

  // 2. Resolve blade position + serial per inspection.
  const positionByInspection = new Map<string, number>();
  const serialByInspection = new Map<string, string | null>();
  if (inspectionIds.size > 0) {
    const inspRows = await fetchInChunks(
      [...inspectionIds],
      DEFAULT_CHUNK_SIZE,
      async (chunk) => {
        const { data } = await supabase
          .from('inspection')
          .select('id, blade:blade_id ( position, serial_number )')
          .in('id', chunk);
        return ((data as unknown[]) ?? []) as Record<string, unknown>[];
      },
    );
    for (const ir of inspRows) {
      const r = ir as Record<string, unknown>;
      const blade = (r.blade as Record<string, unknown>) ?? {};
      positionByInspection.set(r.id as string, Number(blade.position) || 0);
      serialByInspection.set(r.id as string, (blade.serial_number as string) ?? null);
    }
  }

  // 3. Build per-blade correlatives (A1, A2, B1, ...). Order defects within a
  //    blade by creation time to match the Analyze step's annotation order.
  const defectsWithBlade = unique.map((defectId) => {
    const inspId = inspectionByDefect.get(defectId) ?? '';
    return {
      defectId,
      position: positionByInspection.get(inspId) ?? 0,
      serial: serialByInspection.get(inspId) ?? null,
      createdAt: createdAtByDefect.get(defectId) ?? '',
    };
  });
  defectsWithBlade.sort(
    (a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt),
  );

  const counters: Record<number, number> = {};
  for (const d of defectsWithBlade) {
    counters[d.position] = (counters[d.position] || 0) + 1;
    const letter = BLADE_LETTERS[d.position] ?? String(d.position);
    result.set(d.defectId, {
      bladePosition: d.position,
      defectNumber: d.position > 0 ? `${letter}${counters[d.position]}` : null,
      bladeSerial: d.serial,
    });
  }
  return result;
}

/**
 * Call get_repair_photos_by_stage for one repair and return its stage rows
 * (the 11 stages in order, each with a photos[] JSON array).
 */
export async function fetchStagesForRepair(repairId: string): Promise<RepairStageRow[]> {
  const { data, error } = await supabase.rpc('get_repair_photos_by_stage', {
    repair_id_param: repairId,
  });
  if (error) throw new RepairServiceError(error.message, error.code);
  return ((data as unknown[]) ?? []) as RepairStageRow[];
}

/**
 * Read the optional/enabled/z1/z2 flags DIRECTLY from the `repair_stage` table
 * for a set of repairs, keyed by repair_id → stage_code → flags.
 *
 * The read-only RPC get_repair_photos_by_stage does NOT return these columns,
 * so the visibility rule (hide optional groups the technician didn't enable)
 * has to source them from repair_stage. One batched query for all repairs.
 */
export async function fetchStageFlagsByRepair(
  repairIds: string[],
): Promise<Map<string, Map<string, RepairStageFlags>>> {
  const result = new Map<string, Map<string, RepairStageFlags>>();
  const unique = [...new Set(repairIds.filter(Boolean))];
  if (unique.length === 0) return result;

  const rows = await fetchInChunks(unique, DEFAULT_CHUNK_SIZE, async (chunk) => {
    const { data, error } = await supabase
      .from('repair_stage')
      .select('repair_id, stage_code, optional, enabled, z1, z2')
      .in('repair_id', chunk);
    if (error) throw new RepairServiceError(error.message, error.code);
    return ((data as unknown[]) ?? []) as Record<string, unknown>[];
  });

  for (const r of rows) {
    const repairId = r.repair_id as string;
    const stageCode = (r.stage_code as string) ?? '';
    if (!repairId || !stageCode) continue;
    let byStage = result.get(repairId);
    if (!byStage) {
      byStage = new Map<string, RepairStageFlags>();
      result.set(repairId, byStage);
    }
    byStage.set(stageCode, {
      optional: r.optional === true,
      // Optional groups default to DISABLED unless the technician enabled them;
      // mandatory stages (optional=false) are always considered enabled below.
      enabled: r.enabled == null ? true : r.enabled === true,
      z1: numOrNull(r.z1),
      z2: numOrNull(r.z2),
    });
  }
  return result;
}

/**
 * Read repair_photo.metadata for a set of photo ids and return the set of ids
 * that are selected_for_report. The RPCs are read-only and don't expose photo
 * metadata, so we resolve the selection state directly from repair_photo.
 */
export async function fetchPhotoReportMeta(
  photoIds: string[],
): Promise<{ selectedIds: Set<string>; reportOrderById: Map<string, number> }> {
  const selected = new Set<string>();
  const reportOrderById = new Map<string, number>();
  const unique = [...new Set(photoIds.filter(Boolean))];
  if (unique.length === 0) return { selectedIds: selected, reportOrderById };

  // Chunk the .in('id', ...) query: a single request with hundreds of photo ids
  // overflows the PostgREST URL length limit and gets rejected with HTTP 400.
  const rows = await fetchInChunks(unique, DEFAULT_CHUNK_SIZE, async (chunk) => {
    const { data, error } = await supabase
      .from('repair_photo')
      .select('id, metadata')
      .in('id', chunk);
    if (error) throw new RepairServiceError(error.message, error.code);
    return ((data as unknown[]) ?? []) as Record<string, unknown>[];
  });

  for (const r of rows) {
    if (isSelectedForReport(r.metadata)) selected.add(r.id as string);
    const order = reportOrderFromMetadata(r.metadata);
    if (order != null) reportOrderById.set(r.id as string, order);
  }
  return { selectedIds: selected, reportOrderById };
}

export async function fetchSelectedPhotoIds(photoIds: string[]): Promise<Set<string>> {
  return (await fetchPhotoReportMeta(photoIds)).selectedIds;
}

/**
 * Resolve the REAL uploader's readable name per photo id. The read-only RPC
 * get_repair_photos_by_stage doesn't expose the uploader, and repair_photo has
 * no uploader column. The actual user who uploaded a photo from the mobile app
 * is storage.objects.owner_id (matched by name = storage_path), which the
 * frontend can't read directly because the `storage` schema isn't exposed to
 * PostgREST. So we call the SECURITY DEFINER RPC get_repair_photo_uploaders,
 * which resolves owner_id → profiles.name and falls back to the assigned
 * technician when no owner exists. One batched call for all photos.
 */
export async function fetchUploaderByPhotoId(photoIds: string[]): Promise<Map<string, string>> {
  const byId = new Map<string, string>();
  const unique = [...new Set(photoIds.filter(Boolean))];
  if (unique.length === 0) return byId;

  // The RPC takes the photo ids as a query param too, so a single call with
  // hundreds of ids can overflow the URL limit (HTTP 400). Call it in batches.
  const rows = await fetchInChunks(unique, DEFAULT_CHUNK_SIZE, async (chunk) => {
    const { data, error } = await supabase.rpc('get_repair_photo_uploaders', {
      photo_ids: chunk,
    });
    if (error) throw new RepairServiceError(error.message, error.code);
    return ((data as unknown[]) ?? []) as Record<string, unknown>[];
  });

  for (const r of rows) {
    const id = r.photo_id as string;
    const name = (r.uploader_name as string) ?? '';
    if (id && name) byId.set(id, name);
  }
  return byId;
}

/** Map a raw photo object (from the RPC photos[] array) to a RepairPhoto. */
export function mapPhoto(
  raw: Record<string, unknown>,
  repairId: string | null,
  repairStageId: string | null,
  stageCode: string,
  selectedIds: Set<string>,
  uploaderById: Map<string, string>,
  reportOrderById?: Map<string, number>,
): RepairPhoto {
  const id = (raw.photo_id as string) ?? '';
  const storagePath = (raw.storage_path as string) ?? '';
  const thumbnailPath = (raw.thumbnail_path as string) ?? null;
  // Native photos (public 'inspection-photos') resolve to a public URL here.
  // Imported photos (private 'asset-documents', path starts with
  // 'inspection-imports/') need a SIGNED URL, resolved in batch later via
  // applySignedUrlsToStages — leave empty for now so we never hand back a
  // 404-ing public URL for the wrong bucket.
  const url = isImportedPath(storagePath) ? '' : publicUrl(storagePath);
  const thumbnailUrl = isImportedPath(thumbnailPath)
    ? ''
    : thumbnailPath
      ? publicUrl(thumbnailPath)
      : url;
  return {
    id,
    repairId,
    repairStageId,
    stageCode,
    storagePath,
    thumbnailPath,
    filename: (raw.filename as string) ?? '',
    captureOrder: Number(raw.capture_order) || 0,
    capturedAt: (raw.captured_at as string) ?? null,
    repairSelected: selectedIds.has(id),
    reportOrder: reportOrderById?.get(id) ?? null,
    url,
    thumbnailUrl,
    uploadedBy: uploaderById.get(id) ?? null,
  };
}

/** Parse the photos[] value from a stage row into an array of raw photo objects. */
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

/** Collect all photo ids present across a repair's stage rows. */
export function collectPhotoIds(stageRows: RepairStageRow[]): string[] {
  const ids: string[] = [];
  for (const stage of stageRows) {
    for (const p of parsePhotosArray(stage.photos)) {
      const id = p.photo_id as string | undefined;
      if (id) ids.push(id);
    }
  }
  return ids;
}

/**
 * Map a repair's stage rows (from get_repair_photos_by_stage) to RepairStageNode[],
 * resolving photo selection state from `selectedIds`.
 */
export function mapStages(
  repairId: string,
  stageRows: RepairStageRow[],
  selectedIds: Set<string>,
  uploaderById: Map<string, string>,
  stageFlags?: Map<string, RepairStageFlags>,
  reportOrderById?: Map<string, number>,
): RepairStageNode[] {
  const nodes = stageRows.map((stage) => {
    const stageId = stage.repair_stage_id ?? null;
    const stageCode = stage.stage_code ?? '';
    const photos = parsePhotosArray(stage.photos)
      .map((p) => mapPhoto(p, repairId, stageId, stageCode, selectedIds, uploaderById, reportOrderById))
      .sort((a, b) => a.captureOrder - b.captureOrder);
    // Optional/enabled/z1/z2 come from repair_stage (the RPC does NOT return
    // them). When a stage_code isn't present in repair_stage, default to a
    // MANDATORY, enabled stage so nothing breaks (optional=false/enabled=true).
    const flags = stageFlags?.get(stageCode);
    const optional = flags?.optional === true;
    const enabled = flags == null ? true : flags.enabled;
    const z1 = flags ? flags.z1 : numOrNull(stage.z1);
    const z2 = flags ? flags.z2 : numOrNull(stage.z2);
    return {
      stageId,
      stageCode,
      stageLabel: (stage.stage_label as string) ?? '',
      sortOrder: Number(stage.stage_order) || 0,
      note: (stage.stage_note as string) ?? null,
      status: (stage.stage_status as string) ?? null,
      optional,
      enabled,
      z1,
      z2,
      photos,
    };
  });
  // Visibility rule (report / work actually executed, doc §3): keep a stage only
  // when it's mandatory OR its optional group was enabled by the technician.
  // Disabled optional groups (header + sub-stages) are dropped entirely.
  // San Pedro repairs (they have the extra stages): optional groups the app
  // has NOT unlocked show only their header stage (locked); their sub-stages
  // are hidden. Unlocked groups show every stage.
  // San Pedro v2 flow (16 steps, app catalog): legacy rows outside the catalog
  // are hidden; the catalog decides `optional`; group headers always shown
  // (locked when disabled), sub-stages only when their header is unlocked.
  if (isSanPedroV2(nodes.map((n) => n.stageCode))) {
    const headerEnabled = (code: string) => nodes.some((n) => n.stageCode === code && n.enabled);
    const v2 = nodes
      .filter((n) => SAN_PEDRO_V2_BY_CODE[n.stageCode])
      .map((n) => {
        const cat = SAN_PEDRO_V2_BY_CODE[n.stageCode]!;
        return { ...n, optional: cat.optional, enabled: cat.optional ? n.enabled : true };
      })
      .filter((n) => {
        const cat = SAN_PEDRO_V2_BY_CODE[n.stageCode]!;
        if (!cat.optional || cat.group === n.stageCode) return true;
        return headerEnabled(cat.group!);
      });
    v2.sort((a, b) => a.sortOrder - b.sortOrder);
    return v2;
  }
  const sanPedro = nodes.some((n) => isSanPedroStage(n.stageCode));
  const visible = nodes.filter(
    (n) => !n.optional || n.enabled || (sanPedro && OPTIONAL_GROUP_HEADERS.includes(n.stageCode)),
  );
  visible.sort((a, b) => a.sortOrder - b.sortOrder);
  return visible;
}

/**
 * Build the empty catalog stages for a repair with no stage data yet. Only the
 * mandatory stages are shown (optional groups are hidden until the technician
 * activates them), matching the report/work-executed visibility rule.
 */
export function catalogStages(): RepairStageNode[] {
  return REPAIR_STAGE_CATALOG.filter((c) => !c.optional).map((c) => ({
    stageId: null,
    stageCode: c.code,
    stageLabel: c.labelEs,
    sortOrder: c.sortOrder,
    note: null,
    status: null,
    optional: c.optional,
    enabled: !c.optional,
    z1: null,
    z2: null,
    photos: [],
  }));
}

// ─── Service ────────────────────────────────────────────────────────────────
