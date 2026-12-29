import type { RepairCampaignStatus } from '@/types';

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
export const PHOTO_BUCKET = 'inspection-photos';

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

export interface RepairForQuoteRow {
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

export interface RepairStageRow {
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

/** Blade position (1/2/3) + per-blade correlative (A1/A2/B1) per repair_id. */
export interface RepairBladeInfo {
  bladePosition: number;
  defectNumber: string | null;
  /** blade.serial_number resolved in parallel to the position. */
  bladeSerial: string | null;
}

/** Optional-group flags + Z coords for a single stage, read from repair_stage. */
export interface RepairStageFlags {
  optional: boolean;
  enabled: boolean;
  z1: number | null;
  z2: number | null;
}
