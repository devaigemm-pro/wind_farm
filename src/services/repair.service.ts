import { supabase } from '@/lib/supabase';
import {
  OPTIONAL_GROUP_HEADERS,
  REPAIR_STAGE_CATALOG,
  SAN_PEDRO_V2_BY_CODE,
  isSanPedroStage,
  isSanPedroV2,
} from '@/constants/repair-stages';
import { fullName } from '@/utils/fullName';
import { fetchInChunks, DEFAULT_CHUNK_SIZE } from '@/utils/chunk';
import type { RepairCampaignStatus } from '@/types';
import { buildCampaignAnnotationCodeMap, isUuid, BLADE_LETTERS as ANNOTATION_BLADE_LETTERS } from './defectNumbering';
import type { TablesUpdate } from '@/types/supabase';

const db = supabase;

// Repair photos live in the repair_photo table ONLY (never inspection_photo).
// The technician app writes them under the PUBLIC 'inspection-photos' bucket at
// repairs/{repair_id}/{stage_code}/{filename}. repair_photo.storage_path already
// holds the full path relative to the bucket, so we resolve public URLs.
//
// This service reads repair data EXCLUSIVELY through the official RPCs provided
// by the mobile app team:
//   - get_repairs_for_quote(quote_id_param)   → one row per repair/defect
//   - get_repair_photos_by_stage(repair_id_param) → the 11 stages + photos[]
// It never touches inspection_photo for repair photos.
const PHOTO_BUCKET = 'inspection-photos';

export class RepairServiceError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
    this.name = 'RepairServiceError';
  }
}

// ─── Types ────────────────────────────────────────────────────────────────────

/** Aggregated repair campaign header data (campaign + turbine + wind farm). */
export interface RepairCampaignDetail {
  id: string;
  name: string;
  status: RepairCampaignStatus;
  createdAt: string;
  updatedAt: string;
  quoteId: string | null;
  windFarmId: string;
  windFarmName: string | null;
  windFarmLocation: string | null;
  turbineId: string | null;
  turbineName: string | null;
  turbineModel: string | null;
}

/** A defect being repaired in the campaign, as reported by get_repairs_for_quote. */
export interface RepairDefect {
  /** Real defect.id (falls back to the work_order id when no defect_id exists). */
  id: string;
  type: string;
  severity: number;
  side: string | null;
  distanceFromRoot: number;
  widthCm: number | null;
  heightCm: number | null;
  description: string | null;
  bladePosition: number;
  /** Blade serial number (blade.serial_number), resolved via
   *  defect→inspection→blade. Null when the blade or serial can't be resolved. */
  bladeSerial: string | null;
  /** Per-blade sequential correlative (e.g. "A1", "A2", "B1"), matching the
   *  numbering shown in the Analyze step. Resolved via defect→inspection→blade. */
  defectNumber: string | null;
  /** Optional per-defect identifier loaded from the defects spreadsheet
   *  (defect.defect_identifier). Null until populated. */
  defectIdentifier: string | null;
  /** Turbine name from the RPC (used as the blade/turbine label when no blade is known). */
  turbineName: string | null;
}

/** A repair photo (from get_repair_photos_by_stage → photos[]). */
export interface RepairPhoto {
  id: string;
  repairId: string | null;
  repairStageId: string | null;
  stageCode: string;
  storagePath: string;
  thumbnailPath: string | null;
  filename: string;
  captureOrder: number;
  capturedAt: string | null;
  /** Whether the photo is marked for the PDF report (repair_photo.metadata.selected_for_report). */
  repairSelected: boolean;
  /** Position of the photo within the stage's "selected for report" list, set by
   *  dragging (repair_photo.metadata.report_order). Null = never reordered
   *  (falls back to captureOrder). */
  reportOrder: number | null;
  /** Resolved public URL of the full-size photo (storage_path) for the lightbox. */
  url: string;
  /** Resolved public URL of the thumbnail (thumbnail_path) for the grid; falls back to url. */
  thumbnailUrl: string;
  /** Readable name of the REAL user who uploaded the photo (storage.objects.owner_id
   *  via get_repair_photo_uploaders), falling back to the assigned technician; null
   *  when neither can be resolved. */
  uploadedBy: string | null;
}

/** One repair stage (of the 11) with its photos, scoped to a single repair. */
export interface RepairStageNode {
  /** repair_stage_id from the RPC, null when using the catalog fallback. */
  stageId: string | null;
  stageCode: string;
  /** stage_label from the RPC, or the catalog label. */
  stageLabel: string;
  sortOrder: number;
  /** Optional per-stage note written by the technician (stage_note). */
  note: string | null;
  /** stage_status from the RPC, null when no repair yet. */
  status: string | null;
  /** True when the stage belongs to an optional group (Interior lamination /
   *  Core installation). From the RPC; defaults to false when absent. */
  optional: boolean;
  /** Whether the optional group was activated by the technician. From the RPC;
   *  defaults to true when absent (mandatory stages are always enabled). */
  enabled: boolean;
  /** Z1 coordinate (only present on the `analisis_falla` stage). null otherwise. */
  z1: number | null;
  /** Z2 coordinate (only present on the `analisis_falla` stage). null otherwise. */
  z2: number | null;
  photos: RepairPhoto[];
}

/** A defect with its full 11-stage repair cycle. */
export interface RepairDefectNode {
  defect: RepairDefect;
  /** The repair session id (= defect.id in the RPC model). */
  repairId: string | null;
  /** The work_order id driving this node (needed to delete the defect). */
  workOrderId: string | null;
  repairStatus: string | null;
  technicianName: string | null;
  /** Repair progress fields persisted on the `repair` row. Null when unset. */
  startCategory: number | null;
  finalCategory: number | null;
  assignedTechnicianId: string | null;
  progressPercent: number | null;
  /** Coating method text (e.g. "RAL 7035-2009") cached on repair.blade_color.
   *  Null/empty until the background OCR on the repair screen resolves it. */
  bladeColor: string | null;
  stages: RepairStageNode[];
}

/** Full repair tree: defects[] → stages[] (the 11, ordered) → photos[]. */
export type RepairTree = RepairDefectNode[];

/** A technician option (profiles with role='technician') for the assignment combobox. */
export interface Technician {
  id: string;
  name: string;
}

/** Summary data for the repair row in the campaigns panel. */
export interface RepairSummary {
  /** Turbine name (for the "Turbina" column — just the name, not the campaign). */
  turbineName: string | null;
  photosCount: number;
  selectedCount: number;
  defectsCount: number;
  stagesWithPhotos: number;
  totalStages: number;
  /** % of stages that carry at least one photo (0-100). */
  stagesProgressPercent: number;
  /** % of photos marked as viewed (kept for the panel column; always 0 in the new model). */
  viewedPercent: number;
  /** True if at least one repair session is completed. */
  hasCompletedRepair: boolean;
}

// ─── RPC row shapes ───────────────────────────────────────────────────────────

interface RepairForQuoteRow {
  repair_id: string;
  defect_type?: string | null;
  defect_severity?: number | null;
  turbine_name?: string | null;
  repair_status?: string | null;
  technician_name?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  total_photos?: number | null;
}

interface RepairStageRow {
  repair_stage_id: string;
  stage_code: string;
  stage_label?: string | null;
  stage_order?: number | null;
  stage_note?: string | null;
  stage_status?: string | null;
  photo_count?: number | null;
  photos?: unknown;
  /** Optional-group flags returned by get_repair_photos_by_stage. */
  optional?: boolean | null;
  enabled?: boolean | null;
  /** Z1/Z2 coordinates (only on the `analisis_falla` stage). */
  z1?: number | null;
  z2?: number | null;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Safe number parse → null when absent/blank/NaN. */
function numOrNull(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  return isNaN(n) ? null : n;
}

// Imported photos (from spreadsheet/drone imports) live under
// `inspection-imports/...` in the PRIVATE 'asset-documents' bucket and require a
// SIGNED url. Native repair photos live under repairs/... in the PUBLIC
// 'inspection-photos' bucket and resolve to a public url. See the same bucket
// split in drone-upload.service.ts (getPhotoUrl) and useInspectionPhotos.ts.
const IMPORT_PATH_PREFIX = 'inspection-imports/';
const IMPORT_BUCKET = 'asset-documents';
const SIGNED_URL_TTL_SECONDS = 3600;

/** Whether a storage path belongs to the private imports bucket (needs signing). */
function isImportedPath(storagePath: string | null): boolean {
  return !!storagePath && storagePath.startsWith(IMPORT_PATH_PREFIX);
}

/** Resolve a public URL for a storage path in the public inspection-photos bucket. */
function publicUrl(storagePath: string | null): string {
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
async function resolveImportedSignedUrls(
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
function applySignedUrlsToStages(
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
function isSelectedForReport(metadata: unknown): boolean {
  if (!metadata || typeof metadata !== 'object') return false;
  return Boolean((metadata as Record<string, unknown>).selected_for_report);
}

/** Manual position in the report (repair_photo.metadata.report_order), or null. */
function reportOrderFromMetadata(metadata: unknown): number | null {
  if (!metadata || typeof metadata !== 'object') return null;
  const v = (metadata as Record<string, unknown>).report_order;
  const n = typeof v === 'number' ? v : Number(v);
  return v != null && Number.isFinite(n) ? n : null;
}
/**
 * Call get_repairs_for_quote and return its rows. Empty array when no quote.
 */
async function fetchRepairsForQuote(quoteId: string | null): Promise<RepairForQuoteRow[]> {
  if (!quoteId) return [];
  const { data, error } = await db.rpc('get_repairs_for_quote', { quote_id_param: quoteId });
  if (error) throw new RepairServiceError(error.message, error.code);
  return ((data as unknown[]) ?? []) as RepairForQuoteRow[];
}

/** Blade position (1/2/3) + per-blade correlative (A1/A2/B1) per repair_id. */
interface RepairBladeInfo {
  bladePosition: number;
  defectNumber: string | null;
  /** blade.serial_number resolved in parallel to the position. */
  bladeSerial: string | null;
}

const BLADE_LETTERS: Record<number, string> = { 1: 'A', 2: 'B', 3: 'C' };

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
async function resolveBladeInfoByDefect(
  defectIds: string[],
): Promise<Map<string, RepairBladeInfo>> {
  const result = new Map<string, RepairBladeInfo>();
  const unique = [...new Set(defectIds.filter(Boolean))];
  if (unique.length === 0) return result;

  // 1. Load the defects (with inspection + creation order). Chunked to keep the
  //    .in('id', ...) request under the PostgREST URL length limit.
  const defectRows = await fetchInChunks(unique, DEFAULT_CHUNK_SIZE, async (chunk) => {
    const { data } = await db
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
        const { data } = await db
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
async function fetchStagesForRepair(repairId: string): Promise<RepairStageRow[]> {
  const { data, error } = await db.rpc('get_repair_photos_by_stage', {
    repair_id_param: repairId,
  });
  if (error) throw new RepairServiceError(error.message, error.code);
  return ((data as unknown[]) ?? []) as RepairStageRow[];
}

/** Optional-group flags + Z coords for a single stage, read from repair_stage. */
interface RepairStageFlags {
  optional: boolean;
  enabled: boolean;
  z1: number | null;
  z2: number | null;
}

/**
 * Read the optional/enabled/z1/z2 flags DIRECTLY from the `repair_stage` table
 * for a set of repairs, keyed by repair_id → stage_code → flags.
 *
 * The read-only RPC get_repair_photos_by_stage does NOT return these columns,
 * so the visibility rule (hide optional groups the technician didn't enable)
 * has to source them from repair_stage. One batched query for all repairs.
 */
async function fetchStageFlagsByRepair(
  repairIds: string[],
): Promise<Map<string, Map<string, RepairStageFlags>>> {
  const result = new Map<string, Map<string, RepairStageFlags>>();
  const unique = [...new Set(repairIds.filter(Boolean))];
  if (unique.length === 0) return result;

  const rows = await fetchInChunks(unique, DEFAULT_CHUNK_SIZE, async (chunk) => {
    const { data, error } = await db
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
async function fetchPhotoReportMeta(
  photoIds: string[],
): Promise<{ selectedIds: Set<string>; reportOrderById: Map<string, number> }> {
  const selected = new Set<string>();
  const reportOrderById = new Map<string, number>();
  const unique = [...new Set(photoIds.filter(Boolean))];
  if (unique.length === 0) return { selectedIds: selected, reportOrderById };

  // Chunk the .in('id', ...) query: a single request with hundreds of photo ids
  // overflows the PostgREST URL length limit and gets rejected with HTTP 400.
  const rows = await fetchInChunks(unique, DEFAULT_CHUNK_SIZE, async (chunk) => {
    const { data, error } = await db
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
async function fetchSelectedPhotoIds(photoIds: string[]): Promise<Set<string>> {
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
async function fetchUploaderByPhotoId(photoIds: string[]): Promise<Map<string, string>> {
  const byId = new Map<string, string>();
  const unique = [...new Set(photoIds.filter(Boolean))];
  if (unique.length === 0) return byId;

  // The RPC takes the photo ids as a query param too, so a single call with
  // hundreds of ids can overflow the URL limit (HTTP 400). Call it in batches.
  const rows = await fetchInChunks(unique, DEFAULT_CHUNK_SIZE, async (chunk) => {
    const { data, error } = await db.rpc('get_repair_photo_uploaders', {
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
function mapPhoto(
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
function parsePhotosArray(value: unknown): Record<string, unknown>[] {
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
function collectPhotoIds(stageRows: RepairStageRow[]): string[] {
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
function mapStages(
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
function catalogStages(): RepairStageNode[] {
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

export const repairService = {
  /**
   * Get the repair campaign header data with turbine + wind farm.
   * (campaign + turbine + wind farm only — no photo access here.)
   */
  async getRepairCampaign(campaignId: string): Promise<RepairCampaignDetail> {
    const { data, error } = await db
      .from('campaign')
      .select(`
        id, name, status, quote_id, created_at, updated_at, wind_farm_id, turbine_id,
        wind_farm:wind_farm_id ( id, name, location ),
        turbine:turbine_id ( id, name, model )
      `)
      .eq('id', campaignId)
      .single();

    if (error || !data) {
      throw new RepairServiceError(error?.message || 'Repair campaign not found', error?.code);
    }

    const r = data as Record<string, unknown>;
    const wf = (r.wind_farm as Record<string, unknown>) ?? {};
    const turbine = (r.turbine as Record<string, unknown>) ?? {};

    return {
      id: r.id as string,
      name: r.name as string,
      status: ((r.status as string) ?? 'repair_open') as RepairCampaignStatus,
      createdAt: r.created_at as string,
      updatedAt: r.updated_at as string,
      quoteId: (r.quote_id as string) ?? null,
      windFarmId: r.wind_farm_id as string,
      windFarmName: (wf.name as string) ?? null,
      windFarmLocation: (wf.location as string) ?? null,
      turbineId: (r.turbine_id as string) ?? null,
      turbineName: (turbine.name as string) ?? null,
      turbineModel: (turbine.model as string) ?? null,
    };
  },

  /**
   * Build the full repair tree using the official RPCs:
   *   1. campaign.quote_id
   *   2. get_repairs_for_quote(quoteId)        → one node per repair/defect
   *   3. get_repair_photos_by_stage(repairId)  → the 11 stages + photos[]
   *
   * Photos come EXCLUSIVELY from the RPCs (repair_photo), never inspection_photo.
   * Selection state (metadata.selected_for_report) is resolved from repair_photo
   * by photo_id, since the read-only RPCs don't expose metadata.
   */
  async getRepairTree(campaignId: string): Promise<RepairTree> {
    // 1. Campaign → quote_id.
    const { data: campaign, error } = await db
      .from('campaign')
      .select('quote_id')
      .eq('id', campaignId)
      .single();

    if (error || !campaign) {
      throw new RepairServiceError(error?.message || 'Repair campaign not found', error?.code);
    }

    const quoteId = (campaign.quote_id as string) ?? null;
    if (!quoteId) return [];

    // 2. ALL work_orders of the quote (one per defect of the campaign).
    const { data: woRows, error: woErr } = await db
      .from('work_order')
      .select('id, defect_id, turbine_id, blade_side')
      .eq('quote_id', quoteId);
    if (woErr) throw new RepairServiceError(woErr.message, woErr.code);

    const workOrders = ((woRows as unknown[]) ?? []).map((w) => {
      const r = w as Record<string, unknown>;
      return {
        id: r.id as string,
        defectId: (r.defect_id as string) ?? null,
        turbineId: (r.turbine_id as string) ?? null,
        bladeSide: (r.blade_side as string) ?? null,
      };
    });
    if (workOrders.length === 0) return [];

    const workOrderIds = workOrders.map((w) => w.id).filter(Boolean);
    const defectIds = [
      ...new Set(workOrders.map((w) => w.defectId).filter((id): id is string => Boolean(id))),
    ];

    // 3-8 are independent request chains, so they run IN PARALLEL instead of
    // one after another (the sequential waterfall took ~12 round trips):
    //   repairs → (stages RPC per repair ∥ stage flags) → (photo meta ∥ uploaders)
    //   defects → campaign annotation numbering
    //   blade info per defect
    //   turbine names
    // Results are identical; only the request order changed.

    // 3. Repairs of those work_orders → Map<work_order_id, repairRow>.
    const repairByWorkOrder = new Map<string, Record<string, unknown>>();
    const loadRepairs = async () => {
      if (workOrderIds.length === 0) return;
      const repairRows = await fetchInChunks(
        workOrderIds,
        DEFAULT_CHUNK_SIZE,
        async (chunk) => {
          const { data, error: repErr } = await db
            .from('repair')
            .select(
              'id, work_order_id, defect_id, status, technician_id, start_category, final_category, assigned_technician_id, progress_percent, blade_color',
            )
            .in('work_order_id', chunk);
          if (repErr) throw new RepairServiceError(repErr.message, repErr.code);
          return ((data as unknown[]) ?? []) as Record<string, unknown>[];
        },
      );
      for (const rr of repairRows) {
        const r = rr as Record<string, unknown>;
        const woId = r.work_order_id as string;
        if (woId && !repairByWorkOrder.has(woId)) repairByWorkOrder.set(woId, r);
      }
    };

    // 4. Real defect rows → Map<defect_id, defectRow>.
    const defectById = new Map<string, Record<string, unknown>>();
    const loadDefects = async () => {
      if (defectIds.length === 0) return;
      const defectRows = await fetchInChunks(defectIds, DEFAULT_CHUNK_SIZE, async (chunk) => {
        const { data, error: defErr } = await db
          .from('defect')
          .select(
            'id, type, severity, side, distance_from_root, width_cm, height_cm, description, inspection_id, created_at, defect_number, defect_identifier',
          )
          .in('id', chunk);
        if (defErr) throw new RepairServiceError(defErr.message, defErr.code);
        return ((data as unknown[]) ?? []) as Record<string, unknown>[];
      });
      for (const dr of defectRows) {
        const r = dr as Record<string, unknown>;
        defectById.set(r.id as string, r);
      }
    };

    // 5. Blade position + correlative (A27/A28/B4...) resolved via the SHARED
    //    numbering module, so the repair workflow shows EXACTLY the same code as
    //    the quote (the source of truth). The numbering counts ALL annotations
    //    of the whole campaign; the defect ↔ annotation link is
    //    `defect.description` = annotation.id (a 36-char UUID).
    //
    //    We seed buildCampaignAnnotationCodeMap with the inspection ids of the
    //    repair's defects; the function expands to the full campaign internally.
    const loadDefectsAndNumbering = async () => {
      await loadDefects();
      const repairInspectionIds = [
        ...new Set(
          [...defectById.values()]
            .map((d) => (d.inspection_id as string) ?? '')
            .filter(Boolean),
        ),
      ];
      return repairInspectionIds.length > 0
        ? await buildCampaignAnnotationCodeMap(repairInspectionIds)
        : { codeMap: new Map<string, string>(), bladeMap: new Map<string, string>() };
    };

    // Reverse map blade letter (A/B/C) → position (1/2/3) to keep bladePosition
    // consistent with the annotation-derived code.
    const positionByLetter = new Map<string, number>();
    for (const [pos, letter] of Object.entries(ANNOTATION_BLADE_LETTERS)) {
      positionByLetter.set(letter, Number(pos));
    }

    /**
     * Resolve { defectNumber, bladePosition } for a defect, preferring the
     * shared annotation numbering (A27/A28) and falling back to the per-defect
     * resolver when the defect has no valid annotation link.
     */
    const numberingForDefect = (
      defectId: string | null,
    ): { defectNumber: string | null; bladePosition: number } => {
      const fallback = defectId ? bladeInfoByDefect.get(defectId) : undefined;
      const defectRow = defectId ? defectById.get(defectId) : undefined;
      const annId = (defectRow?.description as string) ?? '';

      // SOURCE OF TRUTH: defect.defect_number persisted by the recompute RPC.
      // When present, derive the blade position from its letter prefix so the
      // label matches the code (e.g. "A27" → blade A). Fall through to the
      // runtime annotation numbering only when the column is null (older
      // defects not yet recomputed), preserving the previous behaviour.
      const persisted = (defectRow?.defect_number as string) ?? null;
      if (persisted) {
        const letter = persisted.charAt(0);
        const pos = positionByLetter.get(letter);
        return {
          defectNumber: persisted,
          bladePosition: pos ?? fallback?.bladePosition ?? 0,
        };
      }

      if (annId && isUuid(annId)) {
        const code = annotationCodeMap.get(annId);
        if (code) {
          const letter = annotationBladeMap.get(annId);
          const pos = letter ? positionByLetter.get(letter) : undefined;
          return {
            defectNumber: code,
            bladePosition: pos ?? fallback?.bladePosition ?? 0,
          };
        }
      }
      return {
        defectNumber: fallback?.defectNumber ?? null,
        bladePosition: fallback?.bladePosition ?? 0,
      };
    };

    // 6. Turbine names for the turbines referenced by the work_orders.
    const turbineNameById = new Map<string, string>();
    const turbineIds = [
      ...new Set(workOrders.map((w) => w.turbineId).filter((id): id is string => Boolean(id))),
    ];
    const loadTurbines = async () => {
      if (turbineIds.length === 0) return;
      const turbineRows = await fetchInChunks(turbineIds, DEFAULT_CHUNK_SIZE, async (chunk) => {
        const { data } = await db.from('turbine').select('id, name').in('id', chunk);
        return ((data as unknown[]) ?? []) as Record<string, unknown>[];
      });
      for (const tr of turbineRows) {
        const r = tr as Record<string, unknown>;
        turbineNameById.set(r.id as string, (r.name as string) ?? '');
      }
    };

    // 7. Stages+photos only for work_orders that HAVE a repair (one RPC per
    //    repair, in parallel) ∥ 7b. optional-group flags (optional/enabled/z1/z2)
    //    read DIRECTLY from repair_stage — the RPC doesn't return these columns.
    //    Both only need the repair ids. Then 8 (selection/report order) ∥ 8b
    //    (uploader names), which only need the photo ids.
    const stagesByRepair = new Map<string, RepairStageRow[]>();
    let stageFlagsByRepair: Awaited<ReturnType<typeof fetchStageFlagsByRepair>> = new Map();
    let selectedIds: Awaited<ReturnType<typeof fetchPhotoReportMeta>>['selectedIds'] = new Set();
    let reportOrderById: Awaited<ReturnType<typeof fetchPhotoReportMeta>>['reportOrderById'] =
      new Map();
    let uploaderByPhotoId: Awaited<ReturnType<typeof fetchUploaderByPhotoId>> = new Map();
    const loadRepairChain = async () => {
      await loadRepairs();
      const repairIds = [...repairByWorkOrder.values()].map((r) => r.id as string);
      const [, flags] = await Promise.all([
        Promise.all(
          repairIds.map(async (repairId) => {
            stagesByRepair.set(repairId, await fetchStagesForRepair(repairId));
          }),
        ),
        fetchStageFlagsByRepair(repairIds),
      ]);
      stageFlagsByRepair = flags;
      const allPhotoIds: string[] = [];
      for (const rows of stagesByRepair.values()) {
        allPhotoIds.push(...collectPhotoIds(rows));
      }
      const [meta, uploaders] = await Promise.all([
        fetchPhotoReportMeta(allPhotoIds),
        fetchUploaderByPhotoId(allPhotoIds),
      ]);
      selectedIds = meta.selectedIds;
      reportOrderById = meta.reportOrderById;
      uploaderByPhotoId = uploaders;
    };

    const [annotationMaps, bladeInfoByDefect] = await Promise.all([
      loadDefectsAndNumbering(),
      // Fallback (per-defect counting from 1) ONLY for defects whose description
      // is not a valid annotation UUID, so we never lose a number.
      resolveBladeInfoByDefect(defectIds),
      loadTurbines(),
      loadRepairChain(),
    ]);
    const { codeMap: annotationCodeMap, bladeMap: annotationBladeMap } = annotationMaps;

    // 9. Build one node per work_order (i.e. per defect of the campaign),
    //    keeping the defect's created_at alongside for the final ordering.
    const built = workOrders.map((wo) => {
      const repairRow = repairByWorkOrder.get(wo.id);
      const defectRow = wo.defectId ? defectById.get(wo.defectId) : undefined;
      const numbering = numberingForDefect(wo.defectId);

      const repairId = repairRow ? (repairRow.id as string) : null;
      const repairStatus = repairRow ? ((repairRow.status as string) ?? null) : null;
      const stages = repairId
        ? mapStages(
            repairId,
            stagesByRepair.get(repairId) ?? [],
            selectedIds,
            uploaderByPhotoId,
            stageFlagsByRepair.get(repairId),
            reportOrderById,
          )
        : catalogStages();

      const defect: RepairDefect = {
        id: wo.defectId ?? wo.id,
        type: (defectRow?.type as string) ?? 'other',
        severity: Number(defectRow?.severity) || 0,
        side: (defectRow?.side as string) ?? wo.bladeSide ?? null,
        distanceFromRoot: Number(defectRow?.distance_from_root) || 0,
        widthCm: defectRow?.width_cm != null ? Number(defectRow.width_cm) : null,
        heightCm: defectRow?.height_cm != null ? Number(defectRow.height_cm) : null,
        description: (defectRow?.description as string) ?? null,
        bladePosition: numbering.bladePosition,
        bladeSerial: wo.defectId ? (bladeInfoByDefect.get(wo.defectId)?.bladeSerial ?? null) : null,
        defectNumber: numbering.defectNumber,
        defectIdentifier: (defectRow?.defect_identifier as string) ?? null,
        turbineName: wo.turbineId ? (turbineNameById.get(wo.turbineId) ?? null) : null,
      };

      const node: RepairDefectNode = {
        defect,
        repairId,
        workOrderId: wo.id,
        repairStatus,
        technicianName: null,
        startCategory: repairRow ? numOrNull(repairRow.start_category) : null,
        finalCategory: repairRow ? numOrNull(repairRow.final_category) : null,
        assignedTechnicianId: repairRow ? ((repairRow.assigned_technician_id as string) ?? null) : null,
        progressPercent: repairRow ? numOrNull(repairRow.progress_percent) : null,
        bladeColor: repairRow ? ((repairRow.blade_color as string) || null) : null,
        stages: stages.length > 0 ? stages : catalogStages(),
      };
      return { node, createdAt: (defectRow?.created_at as string) ?? '' };
    });

    // 9b. Imported photos live in the PRIVATE 'asset-documents' bucket (path
    //     starts with 'inspection-imports/') and need a SIGNED url, unlike the
    //     native repair photos in the PUBLIC 'inspection-photos' bucket. Collect
    //     every imported storage/thumbnail path across all stages and resolve
    //     their signed URLs in ONE batched call, then patch the photos in place.
    const importedPaths: (string | null)[] = [];
    for (const { node } of built) {
      for (const stage of node.stages) {
        for (const photo of stage.photos) {
          importedPaths.push(photo.storagePath, photo.thumbnailPath);
        }
      }
    }
    const signedByPath = await resolveImportedSignedUrls(importedPaths);
    for (const { node } of built) {
      applySignedUrlsToStages(node.stages, signedByPath);
    }

    // 10. Order by (bladePosition, defect.created_at) for correlative consistency.
    built.sort((a, b) => {
      const posDiff = a.node.defect.bladePosition - b.node.defect.bladePosition;
      if (posDiff !== 0) return posDiff;
      return a.createdAt.localeCompare(b.createdAt);
    });

    return built.map((b) => b.node);
  },

  /**
   * Toggle whether a photo is selected for the repair report. The RPCs are
   * read-only, so selection is persisted by merging metadata.selected_for_report
   * into repair_photo.metadata (jsonb), reading the current metadata first so we
   * don't drop other keys.
   */
  async setPhotoSelected(photoId: string, selected: boolean): Promise<void> {
    const { data: current, error: readErr } = await db
      .from('repair_photo')
      .select('metadata')
      .eq('id', photoId)
      .single();

    if (readErr) throw new RepairServiceError(readErr.message, readErr.code);

    const metadata = {
      ...(((current?.metadata as Record<string, unknown>) ?? {})),
      selected_for_report: selected,
    };

    const { error } = await db
      .from('repair_photo')
      .update({ metadata })
      .eq('id', photoId);

    if (error) throw new RepairServiceError(error.message, error.code);
  },

  /**
   * Upload a photo from the WEB into a repair stage. This is the first native
   * web-side repair photo upload path (previously photos only came from the
   * mobile app). It mirrors droneUploadService.uploadPhoto:
   *   1. Validate the file is an image (jpeg/png).
   *   2. Upload the File to the PUBLIC 'inspection-photos' bucket under a unique
   *      path. The prefix is `repairs/...` (NOT 'inspection-imports/'), so the
   *      tree later resolves it as a PUBLIC url via publicUrl() — no signed URL.
   *   3. Insert a repair_photo row (repair_id, repair_stage_id, stage_code,
   *      storage_path, filename, capture_order, metadata) so the tree picks it
   *      up via get_repair_photos_by_stage (grouped by repair_stage_id).
   *
   * capture_order is resolved as the next available order within the stage
   * (max existing + 1), falling back to 1.
   */
  async uploadRepairPhoto(
    file: File,
    payload: {
      repairId: string;
      repairStageId: string;
      stageCode: string;
      campaignId: string;
    },
  ): Promise<void> {
    // 1. Validate: only JPEG/PNG images are accepted (same as EvidenceGallery).
    if (file.type !== 'image/jpeg' && file.type !== 'image/png') {
      throw new RepairServiceError(
        `Unsupported file type: ${file.type || 'unknown'}. Only JPEG and PNG are allowed.`,
      );
    }

    // 2. Build a unique storage path in the PUBLIC bucket. The timestamp + a
    //    short random suffix make it collision-proof even for same-name files
    //    dropped in quick succession. The `repairs/` prefix ensures publicUrl()
    //    resolves it (anything NOT starting with 'inspection-imports/').
    const safeName = file.name.replace(/[^\w.-]+/g, '_');
    const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const storagePath = `repairs/${payload.campaignId}/${payload.repairStageId}/${unique}_${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(storagePath, file, { contentType: file.type, upsert: false });
    if (uploadError) {
      throw new RepairServiceError(`Storage upload failed: ${uploadError.message}`);
    }

    // 3. Resolve the next capture_order within this stage (max + 1, else 1).
    let captureOrder = 1;
    const { data: orderRows } = await db
      .from('repair_photo')
      .select('capture_order')
      .eq('repair_stage_id', payload.repairStageId)
      .order('capture_order', { ascending: false })
      .limit(1);
    const top = (orderRows as Array<{ capture_order: number | null }> | null)?.[0];
    if (top?.capture_order != null) captureOrder = Number(top.capture_order) + 1;

    // 4. Insert the repair_photo row. If the DB insert fails, remove the just
    //    uploaded file so we don't leave an orphan object in storage.
    const { error: insertError } = await db.from('repair_photo').insert({
      repair_id: payload.repairId,
      repair_stage_id: payload.repairStageId,
      stage_code: payload.stageCode,
      storage_path: storagePath,
      filename: file.name,
      capture_order: captureOrder,
      metadata: {},
    });
    if (insertError) {
      await supabase.storage.from(PHOTO_BUCKET).remove([storagePath]);
      throw new RepairServiceError(`DB insert failed: ${insertError.message}`, insertError.code);
    }
  },

  /**
   * Persist the manual order of the photos selected for the report. The array
   * is the desired order (first = first in the report); each photo gets
   * metadata.report_order = its index. Metadata is read first and merged so
   * selected_for_report and any other key are preserved. The PDF sorts the
   * selected photos of each stage by this value.
   */
  async setReportOrder(orderedPhotoIds: string[]): Promise<void> {
    const ids = [...new Set(orderedPhotoIds.filter(Boolean))];
    if (ids.length === 0) return;

    const { data: rows, error: readErr } = await db
      .from('repair_photo')
      .select('id, metadata')
      .in('id', ids);
    if (readErr) throw new RepairServiceError(readErr.message, readErr.code);
    const metaById = new Map<string, Record<string, unknown>>(
      ((rows as Array<{ id: string; metadata: unknown }>) ?? []).map((r) => [
        r.id,
        (r.metadata && typeof r.metadata === 'object' ? r.metadata : {}) as Record<string, unknown>,
      ]),
    );

    const results = await Promise.all(
      ids.map((id, index) =>
        db
          .from('repair_photo')
          .update({ metadata: { ...(metaById.get(id) ?? {}), report_order: index } })
          .eq('id', id),
      ),
    );
    const failed = results.find((r: { error: { message: string; code?: string } | null }) => r.error);
    if (failed?.error) throw new RepairServiceError(failed.error.message, failed.error.code);
  },

  /**
   * Move a photo to a DIFFERENT repair stage (within the same defect/repair),
   * to fix a photo uploaded under the wrong stage. Only the row's
   * repair_stage_id + stage_code are updated so the tree (built by
   * get_repair_photos_by_stage, which groups by repair_stage_id) regroups it
   * under the target stage.
   *
   * The file is NOT moved in storage: photo URLs are resolved purely from
   * `storage_path` (see mapPhoto/publicUrl), which is independent of the stage,
   * so the public/signed URL keeps resolving after the move even though the
   * original path still carries the old stage_code segment.
   */
  async movePhotoToStage(
    photoId: string,
    targetStageId: string,
    targetStageCode: string,
  ): Promise<void> {
    const { error } = await db
      .from('repair_photo')
      .update({ repair_stage_id: targetStageId, stage_code: targetStageCode })
      .eq('id', photoId);
    if (error) throw new RepairServiceError(error.message, error.code);
  },

  /**
   * Permanently delete a defect from a repair campaign. The tree is driven by
   * work_order, not defect, so we delete the whole chain children→parents:
   *   repair_photo → repair_stage → repair → work_order → quote_item → defect.
   * repair/repair_stage/repair_photo belong to the mobile team and are NOT
   * guaranteed to cascade, so they're deleted explicitly by repair_id.
   */
  async deleteRepairDefect({
    workOrderId,
    repairId,
    defectId,
  }: {
    workOrderId: string | null;
    repairId: string | null;
    defectId: string | null;
  }): Promise<void> {
    if (repairId) {
      const { error: photoErr } = await db
        .from('repair_photo')
        .delete()
        .eq('repair_id', repairId);
      if (photoErr) throw new RepairServiceError(photoErr.message, photoErr.code);

      const { error: stageErr } = await db
        .from('repair_stage')
        .delete()
        .eq('repair_id', repairId);
      if (stageErr) throw new RepairServiceError(stageErr.message, stageErr.code);

      const { error: repairErr } = await db
        .from('repair')
        .delete()
        .eq('id', repairId);
      if (repairErr) throw new RepairServiceError(repairErr.message, repairErr.code);
    }

    if (workOrderId) {
      if (defectId) {
        const { error: quoteItemErr } = await db
          .from('quote_item')
          .delete()
          .eq('defect_id', defectId);
        if (quoteItemErr) throw new RepairServiceError(quoteItemErr.message, quoteItemErr.code);
      }

      const { error: woErr } = await db
        .from('work_order')
        .delete()
        .eq('id', workOrderId);
      if (woErr) throw new RepairServiceError(woErr.message, woErr.code);
    }

    if (defectId) {
      const { error: defectErr } = await db
        .from('defect')
        .delete()
        .eq('id', defectId);
      if (defectErr) throw new RepairServiceError(defectErr.message, defectErr.code);
    }
  },

  /**
   * Aggregate summary for the repair row in the campaigns panel:
   * defects (= repairs from get_repairs_for_quote), total repair photos
   * (sum of total_photos), and completion (any repair_status='completed').
   * Stage-level progress is derived from get_repair_photos_by_stage.
   */
  async getRepairSummary(campaignId: string): Promise<RepairSummary> {
    const { data: campaign } = await db
      .from('campaign')
      .select('quote_id, turbine:turbine_id ( name )')
      .eq('id', campaignId)
      .single();

    const turbineName =
      ((campaign?.turbine as Record<string, unknown> | null)?.name as string) ?? null;

    const quoteId = (campaign?.quote_id as string) ?? null;

    // defectsCount = ALL defects of the campaign (one work_order per defect),
    // not only those that already have a repair row.
    let defectsCount = 0;
    if (quoteId) {
      const { data: woRows, error: woErr } = await db
        .from('work_order')
        .select('id')
        .eq('quote_id', quoteId);
      if (woErr) throw new RepairServiceError(woErr.message, woErr.code);
      defectsCount = ((woRows as unknown[]) ?? []).length;
    }

    // Photos + completion are still derived from the existing repairs.
    const repairs = await fetchRepairsForQuote(quoteId);
    // Only the MANDATORY stages count toward progress: optional groups
    // (Interior lamination / Core installation) only exist when the technician
    // enables them, so they must not inflate the denominator.
    const mandatoryStageCount = REPAIR_STAGE_CATALOG.filter((c) => !c.optional).length;
    const totalStages = (defectsCount > 0 ? defectsCount : 1) * mandatoryStageCount;

    let photosCount = 0;
    let hasCompletedRepair = false;
    for (const repair of repairs) {
      photosCount += Number(repair.total_photos) || 0;
      if ((repair.repair_status as string) === 'completed') hasCompletedRepair = true;
    }

    // Per-stage detail (stages with photos + selection count) from the RPC.
    let stagesWithPhotos = 0;
    const allPhotoIds: string[] = [];
    if (defectsCount > 0) {
      const repairIds = repairs.map((r) => r.repair_id).filter(Boolean);
      const [stageRowsByRepair, stageFlagsByRepair] = await Promise.all([
        Promise.all(repairs.map((r) => fetchStagesForRepair(r.repair_id))),
        // Optional/enabled flags come from repair_stage (the RPC omits them),
        // so disabled optional groups don't inflate the progress numerator.
        fetchStageFlagsByRepair(repairIds),
      ]);
      repairs.forEach((repair, i) => {
        const rows = stageRowsByRepair[i] ?? [];
        const flags = stageFlagsByRepair.get(repair.repair_id);
        for (const stage of rows) {
          // Skip disabled optional stages so they don't count toward progress
          // (same visibility rule as the tree/report). Flags from repair_stage.
          const f = flags?.get(stage.stage_code ?? '');
          const optional = f?.optional === true;
          const enabled = f == null ? true : f.enabled;
          if (optional && !enabled) continue;
          const photos = parsePhotosArray(stage.photos);
          if (photos.length > 0) stagesWithPhotos += 1;
          for (const p of photos) {
            const id = p.photo_id as string | undefined;
            if (id) allPhotoIds.push(id);
          }
        }
      });
    }

    const selectedIds = await fetchSelectedPhotoIds(allPhotoIds);
    const selectedCount = selectedIds.size;

    return {
      turbineName,
      photosCount,
      selectedCount,
      defectsCount,
      stagesWithPhotos,
      totalStages,
      stagesProgressPercent:
        totalStages > 0 ? Math.round((stagesWithPhotos / totalStages) * 100) : 0,
      viewedPercent: 0,
      hasCompletedRepair,
    };
  },

  /**
   * Update a defect's editable fields (type, defect_number, defect_identifier)
   * with a DIRECT update on the `defect` table.
   *
   * Unlike defectsService.updateDefect, this does NOT run
   * recomputeDefectNumbersForInspection, so a manually edited defect_number
   * stays FIXED (it is not recalculated from the annotation numbering). Only the
   * three columns provided are written; undefined fields are left untouched.
   */
  async updateDefectFields(
    defectId: string,
    fields: {
      type?: string;
      defectNumber?: string | null;
      defectIdentifier?: string | null;
      severity?: number | null;
    },
  ): Promise<void> {
    const patch: Record<string, unknown> = {};
    if (fields.type !== undefined) patch.type = fields.type;
    if (fields.defectNumber !== undefined) patch.defect_number = fields.defectNumber;
    if (fields.defectIdentifier !== undefined) patch.defect_identifier = fields.defectIdentifier;
    if (fields.severity !== undefined) patch.severity = fields.severity;
    if (Object.keys(patch).length === 0) return;

    const { error } = await db.from('defect').update(patch as TablesUpdate<'defect'>).eq('id', defectId);
    if (error) throw new RepairServiceError(error.message, error.code);
  },

  /**
   * Update a repair's progress fields (start/final category, assigned
   * technician, progress %) with a DIRECT update on the `repair` row (same
   * pattern as updateDefectFields — no recompute). Only the fields explicitly
   * provided (not undefined) are written; undefined fields are left untouched.
   */
  async updateRepairProgress(
    repairId: string,
    fields: {
      startCategory?: number | null;
      finalCategory?: number | null;
      assignedTechnicianId?: string | null;
      progressPercent?: number | null;
    },
  ): Promise<void> {
    const patch: Record<string, unknown> = {};
    if (fields.startCategory !== undefined) patch.start_category = fields.startCategory;
    if (fields.finalCategory !== undefined) patch.final_category = fields.finalCategory;
    if (fields.assignedTechnicianId !== undefined)
      patch.assigned_technician_id = fields.assignedTechnicianId;
    if (fields.progressPercent !== undefined) patch.progress_percent = fields.progressPercent;
    if (Object.keys(patch).length === 0) return;

    const { error } = await db.from('repair').update(patch as TablesUpdate<'repair'>).eq('id', repairId);
    if (error) throw new RepairServiceError(error.message, error.code);
  },

  /**
   * Reopen a SINGLE finished defect: set its `repair` row status back to
   * 'in_progress'. As a consequence, if the whole campaign was marked
   * 'repair_done', bump it back to 'repair_in_progress' (work resumed). The
   * campaign bump is a no-op when it's already in progress/open. Robust: reads
   * the campaign status and only writes when it's 'repair_done'.
   */
  async completeDefect(repairId: string): Promise<void> {
    // Mark a SINGLE defect as finished (locks it on the web). The DB trigger
    // repair_recompute_campaign updates the campaign status accordingly.
    const { error } = await db
      .from('repair')
      .update({ status: 'completed', completed_at: new Date().toISOString() })
      .eq('id', repairId);
    if (error) throw new RepairServiceError(error.message, error.code);
  },
  /**
   * Report a SINGLE defect as NOT repaired (red lock on the web). Stored as
   * repair.status = 'not_repaired' (repair.status is free text, no CHECK).
   * Reopening reuses reopenDefect (status back to 'in_progress'). A not-repaired
   * defect is never 'completed', so the DB trigger keeps defect.resolved = false.
   */
  async markDefectNotRepaired(repairId: string): Promise<void> {
    const { error } = await db
      .from('repair')
      .update({ status: 'not_repaired' })
      .eq('id', repairId);
    if (error) throw new RepairServiceError(error.message, error.code);
  },
  async reopenDefect(repairId: string, campaignId: string): Promise<void> {
    // 1. Reopen the defect's repair row.
    const { error: repairErr } = await db
      .from('repair')
      .update({ status: 'in_progress' })
      .eq('id', repairId);
    if (repairErr) throw new RepairServiceError(repairErr.message, repairErr.code);

    // 2. If the campaign was done, resume it (no-op otherwise).
    const { data: campaignRow, error: readErr } = await db
      .from('campaign')
      .select('status')
      .eq('id', campaignId)
      .single();
    if (readErr) throw new RepairServiceError(readErr.message, readErr.code);

    if ((campaignRow as { status?: string } | null)?.status === 'repair_done') {
      await this.updateRepairStatus(campaignId, 'repair_in_progress');
    }
  },

  /**
   * Persist the coating-method text on repair.blade_color with a DIRECT update
   * (same pattern as updateRepairProgress). The value is produced ONCE in the
   * background on the repair screen (RepairWorkflow) via in-browser OCR; the
   * report then reads it from the DB and NEVER runs OCR itself.
   */
  async updateBladeColor(repairId: string, color: string | null): Promise<void> {
    const { error } = await db
      .from('repair')
      .update({ blade_color: color })
      .eq('id', repairId);
    if (error) throw new RepairServiceError(error.message, error.code);
  },

  /**
   * List the technicians (profiles with role='technician') available for the
   * "Técnico a cargo" combobox, ordered by name. The visible label is the full
   * name (name + last_name); the value is the profile id.
   */
  async listTechnicians(): Promise<Technician[]> {
    const { data, error } = await db
      .from('profiles')
      .select('id, name, last_name')
      .eq('role', 'technician')
      .order('name');
    if (error) throw new RepairServiceError(error.message, error.code);
    return ((data as unknown[]) ?? []).map((row) => {
      const r = row as Record<string, unknown>;
      return {
        id: r.id as string,
        name: fullName({ name: r.name as string | null, last_name: r.last_name as string | null }),
      };
    });
  },

  /**
   * Update the repair campaign workflow status.
   */
  async updateRepairStatus(campaignId: string, status: RepairCampaignStatus): Promise<void> {
    const { error } = await db
      .from('campaign')
      .update({ status })
      .eq('id', campaignId);

    if (error) {
      throw new RepairServiceError(error.message, error.code);
    }
  },
};
