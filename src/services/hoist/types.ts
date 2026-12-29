import { type HoistItemType } from '@/constants/hoist-certification-steps';
import type { HoistCertificationStatus } from '@/types';
import type { Database } from '@/types/supabase';

export type TableName = keyof Database['public']['Tables'];


/**
 * Hoist certification ("Certificación de polipastos") web-side service.
 *
 * MIRRORS cleaning.service.ts, but for HOIST-CERTIFICATION campaigns. The
 * structure is a hierarchy of fixed STEPS (pasos) → optional SUB-GROUPS (grupos)
 * → TYPED ITEMS, instead of cleaning's zones → sub-zones → photos. The KEY
 * modeling difference vs cleaning is that leaves are not just photos: each item
 * has an `itemType` and carries the state captured by the mobile app:
 *
 *   • 'photo'        → photos[] only (identical to a cleaning zone).
 *   • 'check'        → a boolean passed (cumple/no cumple); may also have photos.
 *   • 'measurement'  → a numeric/text measurementValue + photos[].
 *
 * ─── DATA CONTRACT (written by the TECHNICIAN MOBILE APP, read-only here) ────
 *
 * The web app NEVER writes hoist-certification items; the mobile team owns these
 * objects and will create them. The contract mirrors cleaning, extended to carry
 * the typed item state (passed / measurement_value):
 *
 *   • RPC  get_hoist_cert_items(campaign_id_param uuid)
 *       Read-only. Returns ONE ROW PER ITEM that has data, shaped like
 *       get_cleaning_photos_by_zone but keyed by the item instead of the zone:
 *         {
 *           hoist_item_id   uuid,       -- row id of the item instance
 *           item_code       text,       -- matches hoist-certification-steps.ts `code`
 *           item_type       text,       -- 'photo' | 'check' | 'measurement'
 *           item_label      text|null,  -- optional display label
 *           item_order      int|null,
 *           passed          boolean|null,     -- for 'check' (and optionally 'measurement')
 *           measurement_value text|null,      -- for 'measurement' (numeric sent as text/number)
 *           measurement_unit  text|null,      -- optional unit (e.g. 'mm', '%')
 *           photo_count     int|null,
 *           photos          jsonb       -- array of photo objects (see below)
 *         }
 *       Each `photos[]` element:
 *         {
 *           photo_id       uuid,
 *           storage_path   text,        -- path in the PUBLIC 'inspection-photos' bucket
 *           thumbnail_path text|null,
 *           filename       text,
 *           capture_order  int,
 *           captured_at    timestamptz|null
 *         }
 *
 *   • TABLE hoist_cert_item   (one row per captured item of a campaign)
 *       id                uuid pk
 *       campaign_id       uuid  -> campaign.id (type='hoist_certification')
 *       item_code         text  -- matches hoist-certification-steps.ts `code`
 *       item_type         text  -- 'photo' | 'check' | 'measurement'
 *       passed            boolean|null   -- cumple/no cumple for 'check'
 *       measurement_value text|null      -- value for 'measurement'
 *       measurement_unit  text|null
 *       metadata          jsonb          -- reserved for future use
 *
 *   • TABLE hoist_cert_photo  (one row per photo, FK to the item it belongs to)
 *       id               uuid pk
 *       campaign_id      uuid  -> campaign.id
 *       hoist_item_id    uuid|null -> hoist_cert_item.id
 *       item_code        text  -- matches hoist-certification-steps.ts `code`
 *       storage_path     text
 *       thumbnail_path   text|null
 *       filename         text
 *       capture_order    int
 *       captured_at      timestamptz|null
 *       metadata         jsonb -- { selected_for_report: boolean }
 *
 *   • STORAGE  PUBLIC bucket 'inspection-photos'
 *       Native hoist-certification photos live under:
 *         hoist/{campaign_id}/{item_code}/{filename}
 *       so storage_path resolves to a PUBLIC url (same as cleaning/...).
 *
 * GRACEFUL DEGRADATION: if the RPC/tables don't exist yet (the mobile team
 * hasn't shipped them), every read falls back to the EMPTY item catalog so the
 * UI still renders the step/group/item skeleton — exactly like cleaning's empty
 * zone catalog. Any error from the RPC or the metadata query is caught and
 * swallowed.
 */
export class HoistCertificationServiceError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
    this.name = 'HoistCertificationServiceError';
  }
}

export const PHOTO_BUCKET = 'inspection-photos';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Aggregated hoist-certification campaign header (campaign + turbine + wind farm). */
/**
 * Data of the hoist printed in the "detalle de la revisión" of the report
 * (campaign.hoist_details). Label fields are pre-filled by OCR of the hoist
 * label photo and editable on the web.
 */
export interface HoistDetails {
  tag?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  year?: string | null;
  /** Inspection date edited on the web (YYYY-MM-DD); absent = label photo upload date. */
  inspectionDate?: string | null;
  /** Manual override; null/absent = computed from the check results. */
  condition?: HoistConditionValue | null;
  /** When OCR of the label photo last ran (so it doesn't run on every visit). */
  ocrAt?: string | null;
}

/** First hoist label photo (item prep_etiqueta_polipasto) and when it was uploaded. */
export interface HoistLabelPhoto {
  url: string;
  /** Every label photo (OCR tries them all; the first is `url`). */
  urls: string[];
  uploadedAt: string | null;
}

export type HoistConditionValue = 'certificado' | 'certificado_con_observaciones' | 'no_certificado';

export interface HoistCampaignDetail {
  id: string;
  name: string;
  status: HoistCertificationStatus;
  createdAt: string;
  updatedAt: string;
  windFarmId: string;
  windFarmName: string | null;
  windFarmLocation: string | null;
  turbineId: string | null;
  turbineName: string | null;
  turbineModel: string | null;
  /** Free text written on the web, printed in the report (campaign.report_comment). */
  reportComment: string | null;
  /** Free text written on the web, printed in the report (campaign.report_recommendation). */
  reportRecommendation: string | null;
  hoistDetails: HoistDetails | null;
}

/** A hoist-certification photo (from get_hoist_cert_items → photos[]). */
export interface HoistPhoto {
  id: string;
  /** Row id of the item instance this photo belongs to (null for catalog fallback). */
  hoistItemId: string | null;
  /** Item code (matches hoist-certification-steps.ts). */
  itemCode: string;
  storagePath: string;
  thumbnailPath: string | null;
  filename: string;
  captureOrder: number;
  capturedAt: string | null;
  /** metadata.selected_for_report. */
  hoistSelected: boolean;
  /** Manual position in the report (metadata.report_order), set by dragging.
   *  Null = never reordered (falls back to captureOrder). */
  reportOrder: number | null;
  /** Resolved public URL of the full-size photo (for the lightbox). */
  url: string;
  /** Resolved public URL of the thumbnail (for the grid); falls back to url. */
  thumbnailUrl: string;
  /** Real uploader's name (storage owner via get_hoist_photo_uploaders); null when unknown. */
  uploadedBy: string | null;
}

/**
 * One typed ITEM leaf of the hoist-certification tree. The `itemType` drives how
 * the web renders it:
 *   - 'photo'        → photos[] gallery with selection for the report.
 *   - 'check'        → pass/fail indicator from `passed` (+ optional photos).
 *   - 'measurement'  → `measurementValue` (+ unit) and photos[] with selection.
 */
export interface HoistItemNode {
  /** hoist_item_id from the RPC, null for the catalog fallback. */
  itemId: string | null;
  itemCode: string;
  itemLabel: string;
  itemType: HoistItemType;
  sortOrder: number;
  /** For 'check' (and optionally 'measurement'): cumple (true) / no cumple (false) / sin dato (null). */
  passed: boolean | null;
  /** For 'measurement': the captured value (numeric or text). Null = sin dato. */
  measurementValue: number | string | null;
  /** Optional measurement unit (e.g. 'mm', '%'). */
  measurementUnit: string | null;
  photos: HoistPhoto[];
}

/**
 * One SUB-GROUP of a step (e.g. "Cadena de carga"). Holds typed items. Only
 * steps that have groups populate this; a step without groups holds its items
 * directly in HoistStepNode.items.
 */
export interface HoistGroupNode {
  groupCode: string;
  groupLabel: string;
  sortOrder: number;
  items: HoistItemNode[];
}

/**
 * One STEP (paso) node of the tree. A step either holds items DIRECTLY (`items`,
 * `groups` empty) or groups them under `groups` (`items` empty).
 */
export interface HoistStepNode {
  stepCode: string;
  stepLabel: string;
  sortOrder: number;
  /** True when this step uses sub-groups (groups populated, items empty). */
  hasGroups: boolean;
  items: HoistItemNode[];
  groups: HoistGroupNode[];
}

/** Full hoist-certification tree: ordered STEPS → (groups) → typed items. */
export type HoistTree = HoistStepNode[];

/** Summary data for the hoist-certification row in the campaigns panel. */
export interface HoistSummary {
  turbineName: string | null;
  photosCount: number;
  selectedCount: number;
  /** Number of items that carry data (photos, a check result, or a measurement). */
  itemsWithData: number;
  /** Total items (from the catalog). */
  totalItems: number;
  /** % of items that carry data (0-100). */
  itemsProgressPercent: number;
  /** Number of 'check' items that passed (cumple). */
  checksPassed: number;
  /** Number of 'check' items captured (passed !== null). */
  checksEvaluated: number;
  /** Kept for panel-column parity with cleaning/repair; always 0 here. */
  viewedPercent: number;
}

// ─── RPC row shapes ───────────────────────────────────────────────────────────

export interface HoistItemRow {
  hoist_item_id?: string | null;
  item_code?: string | null;
  item_type?: string | null;
  item_label?: string | null;
  item_order?: number | null;
  passed?: boolean | null;
  measurement_value?: number | string | null;
  measurement_unit?: string | null;
  photo_count?: number | null;
  photos?: unknown;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/** One turbine (child campaign) of a parent hoist campaign, with its progress. */
export interface HoistGroupTurbine {
  /** Child campaign id (the one the mobile app writes to). */
  campaignId: string;
  turbineId: string | null;
  turbineName: string;
  status: HoistCertificationStatus;
  photosCount: number;
  itemsWithData: number;
  totalItems: number;
  /** Every catalog item has its data → included in the campaign report. */
  complete: boolean;
  /** Report condition (no_certificado → Anexo II report). */
  condition: HoistConditionValue;
}

/** Parent hoist campaign (type='hoist_certification_group') with its turbines. */
export interface HoistGroupDetail {
  id: string;
  name: string;
  status: HoistCertificationStatus;
  createdAt: string;
  windFarmId: string;
  windFarmName: string | null;
  turbines: HoistGroupTurbine[];
}

// ─── Service ────────────────────────────────────────────────────────────────
