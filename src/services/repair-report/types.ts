import { jsPDF } from 'jspdf';

/** jsPDF instance augmented by jspdf-autotable with the last-table position. */
export type JsPDFWithAutoTable = jsPDF & { lastAutoTable?: { finalY: number } };

export interface RepairReportData {
  campaignId: string;
  /** When set, the report is scoped to a SINGLE defect (only its photos/data). */
  defectId?: string;
}

export type RGB = [number, number, number];

/**
 * One selected repair photo, with ALL the context needed to render its block.
 * Every field is sourced from the DB (repair_photos_detailed view + defect table).
 * Fields that don't exist in the DB are left empty — never invented.
 */
export interface RepairPhotoForPdf {
  /** repair_photo id (repair_photos_detailed.photo_id / id). */
  photoId: string;
  /** defect.id this photo belongs to (view.defect_id). */
  defectId: string | null;
  /** repair.id this photo belongs to (view.repair_id). The RepairWorkflow UI
   *  identifies each "defect node" by repair_id, so per-defect scoping filters
   *  by this value, not by defect_id. */
  repairId: string | null;
  /** repair stage code (view.stage_code) — used for ordering/labels. */
  stageCode: string;
  /** Human-readable stage name (shown as "Descripción" in the block). view.stage_label. */
  stageLabel: string;
  /** repair stage_order for grouping/ordering photos by stage. */
  stageOrder: number;
  captureOrder: number;
  /** captured_at (or repair_completed_at) — used for the Fecha field. */
  capturedAt: string | null;
  repairCompletedAt: string | null;
  /** blade side reported on the photo/stage (view.blade_side). */
  bladeSide: string | null;
  /** turbine name (view.turbine_name). */
  turbineName: string | null;
  /** raw storage_path (used to batch-resolve signed URLs for imported photos). */
  storagePath: string;
  /** public URL (native) or signed URL (imported) resolved from storage_path. */
  url: string;
  /** whether metadata.selected_for_report is true. */
  selected: boolean;
  /** Manual position set by dragging in the repair screen
   *  (metadata.report_order). Null = never reordered (falls back to captureOrder). */
  reportOrder: number | null;
}

/**
 * A defect (from the `defect` table, keyed by repair_photos_detailed.defect_id).
 * Provides Largo/Ancho/lado and blade position for the block table.
 */
export interface DefectForPdf {
  id: string;
  type: string;
  severity: number | null;
  distanceFromRoot: number | null;
  widthCm: number | null;
  heightCm: number | null;
  side: string | null;
  description: string | null;
  /** Per-blade correlative (e.g. "A27") persisted on defect.defect_number. */
  defectNumber: string | null;
  /** Optional per-defect identifier loaded from the defects spreadsheet
   *  (defect.defect_identifier). Null until populated. */
  defectIdentifier: string | null;
  /** blade position (1=A, 2=B, 3=C) resolved via defect→inspection→blade. */
  bladePosition: number;
  /** blade serial number resolved via defect→inspection→blade. */
  bladeSerial: string | null;
}

export interface RepairPdfContext {
  campaignName: string;
  status: string;
  createdAt: string;
  windFarmName: string;
  windFarmLocation: string;
  /** wind_farm.country (dynamic, from DB). '' when not yet loaded. */
  country: string;
  /** wind_farm.client (dynamic, from DB). '' when not yet loaded. */
  client: string;
  /** turbine.manufacturer (dynamic, from DB). '' when not yet loaded. */
  manufacturer: string;
  /** Total man-hours (HH) = Σ(quote_item.labor_hours × coalesce(technicians,1)). null when no quote/items. */
  totalHH: number | null;
  /** Name of the user who GENERATES the report (auth.uid → profiles). NA fallback. */
  reportedBy: string;
  /** Distinct technicians who performed the repairs (repair.technician_id → profiles). '' when none. */
  techniciansInCharge: string;
  /** wind_farm.manager_name (dynamic, from DB) — signer on the signature page. */
  managerName: string;
  /** wind_farm.manager_role (dynamic, from DB) — signer's role/title. */
  managerRole: string;
  /** JPEG data URL of the document manager's signature (null = none → blank line). */
  managerSignature: string | null;
  turbineName: string;
  turbineModel: string;
  companyName: string;
  technicianName: string;
  technicianEmail: string;
  /** repair start/end dates from the view (BD), for portada/año. */
  repairStartedAt: string | null;
  repairCompletedAt: string | null;
  blades: { position: number; serialNumber: string | null; lengthMeters: number | null }[];
  defects: DefectForPdf[];
  photos: RepairPhotoForPdf[];
  /** Z1/Z2 of the `analisis_falla` stage, keyed by repair_id. Damage location
   *  is computed as (z1 + z2) / 2. Null components when not yet entered. */
  failureZByRepair: Record<string, { z1: number | null; z2: number | null }>;
  /** Coating method text (e.g. "RAL 7035-2009") read from `repair.blade_color`
   *  in the DB. The value is produced ONCE in the background on the repair
   *  screen (RepairWorkflow) via in-browser OCR and cached in the column; the
   *  report NEVER runs OCR — it only reads this cached value. Null when it
   *  hasn't been resolved yet. */
  bladeColor: string | null;
  /** repair.final_category (1-5) of the repair in scope. Null when absent. */
  finalCategory: number | null;
  /** repair.progress_percent (0-100) of the repair in scope. Null when absent. */
  progressPercent: number | null;
  /** Name of repair.assigned_technician_id (→ profiles) of the repair in scope.
   *  Null when no assigned technician. */
  assignedTechnicianName: string | null;
  /** Per-repair progress/category/assigned-technician values, keyed by repair_id.
   *  Used to resolve the 4 fields above AFTER the per-defect scope is applied. */
  repairProgressByRepairId: Record<
    string,
    {
      startCategory: number | null;
      finalCategory: number | null;
      progressPercent: number | null;
      assignedTechnicianName: string | null;
      bladeColor: string | null;
    }
  >;
}

// ─── Constants ──────────────────────────────────────────────────────────────
