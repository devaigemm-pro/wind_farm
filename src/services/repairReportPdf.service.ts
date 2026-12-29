import { jsPDF } from 'jspdf';
import autoTable, { type CellHookData } from 'jspdf-autotable';
import { supabase } from '@/lib/supabase';
import { getStageCatalogLabel } from '@/constants/repair-stages';
import { fullName } from '@/utils/fullName';
import { documentManagerSignatureService } from '@/services/document-manager-signature.service';

const db = supabase;

// ─── Types ────────────────────────────────────────────────────────────────────

/** jsPDF instance augmented by jspdf-autotable with the last-table position. */
type JsPDFWithAutoTable = jsPDF & { lastAutoTable?: { finalY: number } };

export interface RepairReportData {
  campaignId: string;
  /** When set, the report is scoped to a SINGLE defect (only its photos/data). */
  defectId?: string;
}

type RGB = [number, number, number];

/**
 * One selected repair photo, with ALL the context needed to render its block.
 * Every field is sourced from the DB (repair_photos_detailed view + defect table).
 * Fields that don't exist in the DB are left empty — never invented.
 */
interface RepairPhotoForPdf {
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
interface DefectForPdf {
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

interface RepairPdfContext {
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

const COLOR_PRIMARY = '#5A8F5A';
const COLOR_COVER_BG = '#5A8F5A';
const COLOR_HEADER_TABLE: RGB = [90, 143, 90];
const NA = 'N/A';

// Block (per-photo) palette — replicates the client's HG Windtec report image.
const COLOR_BLOCK_LABEL_BG: RGB = [225, 238, 225]; // verde tenue claro (etiquetas)
const COLOR_BLOCK_VALUE_BG: RGB = [255, 255, 255]; // blanco (valores)
const COLOR_BLOCK_ORANGE: RGB = [255, 140, 0]; // naranja (categoría del daño)
const COLOR_BLOCK_LABEL_TEXT: RGB = [0, 0, 0]; // negro bold (etiquetas)

/**
 * Colors by damage category (1-5), matching the "Categorización de Daños"
 * table (renderDamageCategorizationPage) exactly: teal 1-2, amber 3,
 * orange 4, red 5. Shared so every place that shows a category color
 * (the categorization table AND the per-photo "Categoría del daño" cell)
 * stays visually consistent.
 */
const CATEGORY_COLORS: Record<number, RGB> = {
  1: [0, 139, 148], // teal/cyan
  2: [0, 139, 148], // teal/cyan
  3: [255, 179, 0], // amber/gold
  4: [255, 140, 0], // orange
  5: [255, 0, 0], // red
};

/** Color for a damage category cell; falls back to the orange block color
 *  when the category is out of range or absent (keeps prior visual behavior
 *  for N/A cases). */
function categoryColor(category: number | null | undefined): RGB {
  if (category != null && CATEGORY_COLORS[category]) return CATEGORY_COLORS[category]!;
  return COLOR_BLOCK_ORANGE;
}

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 14;

const BLADE_LABELS: Record<number, string> = { 1: 'A', 2: 'B', 3: 'C' };

// Human-readable defect type labels (mirrors reportPdf.service.ts DEFECT_TYPE_LABELS).
const DEFECT_TYPE_LABELS: Record<string, string> = {
  le_erosion: 'Erosión LE',
  vortex: 'Vortex (paneles faltantes)',
  paint_defect: 'Daños de pintura',
  crack: 'Grieta',
  delamination: 'Delaminación',
  lightning_damage: 'Daño por rayo',
  other: 'Otros',
};

function formatDefectType(type: string): string {
  return DEFECT_TYPE_LABELS[type] || type.toUpperCase().replace(/_/g, ' ');
}

/**
 * Compose the defect display name exactly like the technician app (doc §6):
 *   type + " " + defect_number + "-" + defect_identifier
 * The type is separated by a space; number and identifier are joined with a
 * dash; empty parts are omitted (e.g. "Grieta A27-XYZ" or "Grieta A27").
 */
function composeDefectName(
  type: string,
  defectNumber: string | null,
  defectIdentifier: string | null,
): string {
  const typeLabel = formatDefectType(type);
  const num = defectNumber?.trim() || '';
  const ident = defectIdentifier?.trim() || '';
  const numberPart = [num, ident].filter(Boolean).join('-');
  return [typeLabel, numberPart].filter(Boolean).join(' ');
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function hexToRgb(hex: string): RGB {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function formatDateES(dateStr: string | null | undefined): string {
  if (!dateStr) return NA;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return NA;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${d.getFullYear()}`;
}

const MONTHS_ABBR = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

/**
 * es-CL short date (DD-MM-YYYY) for the cover subtitle — same format as the
 * inspection cover (toLocaleDateString('es-CL')). NA if empty/invalid.
 */
function formatDateShortCL(dateStr: string | null | undefined): string {
  if (!dateStr) return NA;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return NA;
  return d.toLocaleDateString('es-CL');
}

/** DD-Mon-YYYY (e.g. "05-Mar-2024") for the block "Fecha" field. Empty if no date. */
function formatDateBlock(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  return `${day}-${MONTHS_ABBR[d.getMonth()]}-${d.getFullYear()}`;
}

/**
 * Maps a defect side / blade_side value to the X marks for the block table.
 * LE → B.Ataque, TE → B.Salida, PS/pressure → Lado de Alta, SS/suction → Lado de Baja.
 * All others empty. Never invents a mark.
 */
function sideMarks(side: string | null | undefined): {
  ladoAlta: string;
  ladoBaja: string;
  bAtaque: string;
  bSalida: string;
} {
  const out = { ladoAlta: '', ladoBaja: '', bAtaque: '', bSalida: '' };
  if (!side) return out;
  const s = side.toString().trim().toLowerCase();
  if (s === 'le' || s.includes('leading') || s.includes('ataque')) out.bAtaque = 'X';
  else if (s === 'te' || s.includes('trailing') || s.includes('salida')) out.bSalida = 'X';
  else if (s === 'ps' || s.includes('pressure') || s.includes('alta')) out.ladoAlta = 'X';
  else if (s === 'ss' || s.includes('suction') || s.includes('baja')) out.ladoBaja = 'X';
  return out;
}

// ─── In-memory caches (per browser tab) ──────────────────────────────────────
// Generating a report used to re-query the whole campaign and re-download and
// re-compress every image each time. While the user stays on the repair
// screen the data is reused; RepairWorkflow clears the cache on mount and after
// every successful edit (clearRepairReportCache) so a report never shows stale
// data. Images are cached by URL (same URL = same bytes).
const repairDataCache = new Map<string, Promise<RepairPdfContext>>();
const imageCache = new Map<string, Promise<string | null>>();
let coverCache: Promise<string | null> | null = null;

/** Drop cached report data (all campaigns, or one). Images stay cached. */
export function clearRepairReportCache(campaignId?: string): void {
  if (campaignId) repairDataCache.delete(campaignId);
  else repairDataCache.clear();
}

function getRepairDataCached(campaignId: string): Promise<RepairPdfContext> {
  let p = repairDataCache.get(campaignId);
  if (!p) {
    p = fetchRepairData(campaignId);
    repairDataCache.set(campaignId, p);
    // Never keep a failed load.
    p.catch(() => repairDataCache.delete(campaignId));
  }
  return p;
}

function loadImageAsBase64(url: string): Promise<string | null> {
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
async function prefetchImages(urls: string[], concurrency = 8): Promise<void> {
  const queue = [...new Set(urls.filter(Boolean))];
  const worker = async () => {
    while (queue.length > 0) {
      const u = queue.shift();
      if (u) await loadImageAsBase64(u);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
}

async function loadImageAsBase64Uncached(url: string): Promise<string | null> {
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

// Imported photos live under `inspection-imports/...` in the PRIVATE
// 'asset-documents' bucket and need a SIGNED url; native repair photos live
// under repairs/... in the PUBLIC 'inspection-photos' bucket (public url).
// Same bucket split as repair.service.ts / drone-upload.service.ts.
const PDF_IMPORT_PATH_PREFIX = 'inspection-imports/';
const PDF_IMPORT_BUCKET = 'asset-documents';

function isImportedPhotoPath(storagePath: string): boolean {
  return !!storagePath && storagePath.startsWith(PDF_IMPORT_PATH_PREFIX);
}

function resolvePhotoUrl(storagePath: string): string {
  // Imported photos can't be resolved synchronously (private bucket, signed
  // url). Return '' here; they're patched in batch after the fetch loop. Native
  // repair photos resolve to a public URL from 'inspection-photos'.
  if (isImportedPhotoPath(storagePath)) return '';
  const { data } = supabase.storage.from('inspection-photos').getPublicUrl(storagePath);
  return data?.publicUrl ?? '';
}

/**
 * Batch-resolve SIGNED urls for imported photo paths (private 'asset-documents'
 * bucket), keyed by storage path. One call for all paths.
 */
async function resolveImportedPhotoSignedUrls(
  paths: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = [...new Set(paths.filter(isImportedPhotoPath))];
  if (unique.length === 0) return map;

  const { data } = await supabase.storage
    .from(PDF_IMPORT_BUCKET)
    .createSignedUrls(unique, 3600);

  for (const item of data ?? []) {
    if (item.signedUrl && !item.error && item.path) {
      map.set(item.path, item.signedUrl);
    }
  }
  return map;
}

// ─── Data Fetching ────────────────────────────────────────────────────────────

/** Reads a possibly-JSON metadata value and returns whether selected_for_report is true. */
function isSelectedForReport(metadata: unknown): boolean {
  let obj: unknown = metadata;
  if (typeof obj === 'string') {
    try {
      obj = JSON.parse(obj);
    } catch {
      return false;
    }
  }
  if (!!obj && typeof obj === 'object') {
    return Boolean((obj as Record<string, unknown>).selected_for_report);
  }
  return false;
}

/** Reads metadata.report_order (manual order of the photos selected for the report). */
function reportOrderFromMetadata(metadata: unknown): number | null {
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

/** Manual drag order first (report_order), then the rest by captureOrder — the
 *  same rule the repair screen uses for the "selected for report" column. */
function byReportOrder(a: RepairPhotoForPdf, b: RepairPhotoForPdf): number {
  const ao = a.reportOrder;
  const bo = b.reportOrder;
  if (ao != null && bo != null && ao !== bo) return ao - bo;
  if (ao != null && bo == null) return -1;
  if (ao == null && bo != null) return 1;
  return a.captureOrder - b.captureOrder;
}

/** Safe number parse → null when absent. */
function numOrNull(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  return isNaN(n) ? null : n;
}

async function fetchRepairData(campaignId: string): Promise<RepairPdfContext> {
  // 1. Campaign + turbine + wind farm
  const { data: campaign, error: campErr } = await db
    .from('campaign')
    .select(`
      id, name, status, created_at, quote_id, turbine_id,
      wind_farm:wind_farm_id ( name, location, manager_name, manager_role, country, client ),
      turbine:turbine_id ( id, name, model, manufacturer )
    `)
    .eq('id', campaignId)
    .single();

  if (campErr || !campaign) throw campErr || new Error('Repair campaign not found');

  const wf = (campaign.wind_farm as Record<string, unknown>) ?? {};
  const turbine = (campaign.turbine as Record<string, unknown>) ?? {};
  const turbineId = (turbine.id as string) ?? campaign.turbine_id ?? null;

  // 2. Blades of the turbine
  const bladesP = (async () => {
  let blades: RepairPdfContext['blades'] = [];
  if (turbineId) {
    const { data: bladeRows } = await db
      .from('blade')
      .select('position, serial_number, length_meters')
      .eq('turbine_id', turbineId)
      .order('position');
    blades = ((bladeRows as unknown[]) ?? []).map((b) => {
      const r = b as Record<string, unknown>;
      return {
        position: Number(r.position),
        serialNumber: (r.serial_number as string) ?? null,
        lengthMeters: r.length_meters != null ? Number(r.length_meters) : null,
      };
    });
  }
  return blades;
  })();

  // 3. Technician info — prefer the quote's quoted_by, fallback to campaign creator.
  const technicianP = (async () => {
  let technicianName = NA;
  let technicianEmail = '';
  let quotedById: string | null = null;
  if (campaign.quote_id) {
    const { data: quote } = await db
      .from('quote')
      .select('quoted_by')
      .eq('id', campaign.quote_id)
      .single();
    quotedById = (quote?.quoted_by as string) ?? null;
  }
  if (quotedById) {
    const { data: prof } = await db
      .from('profiles')
      .select('name, last_name, email')
      .eq('id', quotedById)
      .single();
    if (prof) {
      technicianName = fullName({ name: prof.name as string, last_name: prof.last_name as string | null }) || NA;
      technicianEmail = (prof.email as string) || '';
    }
  }
  return { technicianName, technicianEmail };
  })();

  // 4. Repair photos — from the OFFICIAL view `repair_photos_detailed` (one row per
  //    photo, with all context). We filter by the campaign's quote_id and order by
  //    stage_order then capture_order. We NEVER read inspection_photo for repair
  //    evidence. Every value below comes from the view (BD) — nothing invented.
  let photos: RepairPhotoForPdf[] = [];
  let repairStartedAt: string | null = null;
  let repairCompletedAt: string | null = null;
  const defectIdsFromView = new Set<string>();

  if (campaign.quote_id) {
    const { data: viewRows, error: viewErr } = await db
      .from('repair_photos_detailed')
      .select('photo_id,storage_path,thumbnail_path,filename,capture_order,captured_at,uploaded_at,metadata,repair_stage_id,stage_code,stage_label,stage_order,stage_note,stage_status,repair_id,repair_status,repair_started_at,repair_completed_at,technician_id,technician_name,technician_email,work_order_id,quote_id,blade_side,defect_id,defect_type,defect_description,defect_severity,turbine_id,turbine_name,wind_farm_id,wind_farm_name')
      .eq('quote_id', campaign.quote_id)
      .order('stage_order')
      .order('capture_order');
    if (viewErr) throw viewErr;

    for (const rr of (viewRows as unknown[]) ?? []) {
      const r = rr as Record<string, unknown>;
      const photoId = (r.photo_id as string) ?? (r.id as string) ?? '';
      if (!photoId) continue;

      const storagePath = (r.storage_path as string) ?? '';
      const defectId = (r.defect_id as string) ?? null;
      const repairId = (r.repair_id as string) ?? null;
      if (defectId) defectIdsFromView.add(defectId);

      // Track repair timeframe from the BD (any row carries it).
      if (!repairStartedAt && r.repair_started_at) {
        repairStartedAt = r.repair_started_at as string;
      }
      if (!repairCompletedAt && r.repair_completed_at) {
        repairCompletedAt = r.repair_completed_at as string;
      }

      const stageCode = (r.stage_code as string) ?? '';
      const stageLabel =
        (r.stage_label as string) ||
        (stageCode ? getStageCatalogLabel(stageCode, 'es') : '');

      photos.push({
        photoId,
        defectId,
        repairId,
        stageCode,
        stageLabel,
        stageOrder: Number(r.stage_order) || 0,
        captureOrder: Number(r.capture_order) || 0,
        capturedAt: (r.captured_at as string) ?? null,
        repairCompletedAt: (r.repair_completed_at as string) ?? null,
        bladeSide: (r.blade_side as string) ?? null,
        turbineName: (r.turbine_name as string) ?? null,
        storagePath,
        url: resolvePhotoUrl(storagePath),
        selected: isSelectedForReport(r.metadata),
        reportOrder: reportOrderFromMetadata(r.metadata),
      });
    }

    // Imported photos (private 'asset-documents' bucket) need SIGNED urls, which
    // can't be resolved synchronously inside the loop above. Resolve them all in
    // ONE batched call and patch the photos; native photos keep their public URL.
    const importedSignedByPath = await resolveImportedPhotoSignedUrls(
      photos.map((p) => p.storagePath),
    );
    for (const p of photos) {
      if (isImportedPhotoPath(p.storagePath)) {
        p.url = importedSignedByPath.get(p.storagePath) ?? '';
      }
    }
  }

  // 4b. Filter to selected_for_report=true. If NONE selected, fall back to all.
  const anySelected = photos.some((p) => p.selected);
  if (anySelected) {
    photos = photos.filter((p) => p.selected);
  }

  // 5. Defect dimensions/sides — read the `defect` table by the defect_id set from
  //    the view. This populates Largo/Ancho/lados. Blade position + serial are
  //    resolved via defect → inspection → blade.
  const defects: DefectForPdf[] = [];
  if (defectIdsFromView.size > 0) {
    const defectIds = [...defectIdsFromView];
    const { data: defectRows, error: defErr } = await db
      .from('defect')
      .select('id, type, severity, distance_from_root, width_cm, height_cm, side, description, defect_number, defect_identifier, inspection_id')
      .in('id', defectIds);
    if (defErr) throw defErr;

    // Resolve blade (position + serial) per defect via inspection → blade.
    const inspectionIds = [
      ...new Set(
        ((defectRows as unknown[]) ?? [])
          .map((d) => (d as Record<string, unknown>).inspection_id as string)
          .filter(Boolean),
      ),
    ];
    const bladeByInspection: Record<string, { position: number; serial: string | null }> = {};
    if (inspectionIds.length > 0) {
      const { data: inspRows } = await db
        .from('inspection')
        .select('id, blade:blade_id ( position, serial_number )')
        .in('id', inspectionIds);
      for (const ir of (inspRows as unknown[]) ?? []) {
        const r = ir as Record<string, unknown>;
        const blade = (r.blade as Record<string, unknown>) ?? {};
        bladeByInspection[r.id as string] = {
          position: Number(blade.position) || 0,
          serial: (blade.serial_number as string) ?? null,
        };
      }
    }

    for (const dr of (defectRows as unknown[]) ?? []) {
      const r = dr as Record<string, unknown>;
      const inspId = (r.inspection_id as string) ?? '';
      const bladeInfo = bladeByInspection[inspId] ?? { position: 0, serial: null };
      defects.push({
        id: (r.id as string) ?? '',
        type: (r.type as string) ?? 'other',
        severity: numOrNull(r.severity),
        distanceFromRoot: numOrNull(r.distance_from_root),
        widthCm: numOrNull(r.width_cm),
        heightCm: numOrNull(r.height_cm),
        side: (r.side as string) ?? null,
        description: (r.description as string) ?? null,
        defectNumber: (r.defect_number as string) ?? null,
        defectIdentifier: (r.defect_identifier as string) ?? null,
        bladePosition: bladeInfo.position,
        bladeSerial: bladeInfo.serial,
      });
    }
  }

  // 5b. Z1/Z2 of the `analisis_falla` stage per repair — the damage location is
  //     (z1 + z2) / 2 (doc §4). z1/z2 live ONLY on the analisis_falla row of
  //     repair_stage; they may be null when the technician hasn't entered them.
  const failureZByRepair: Record<string, { z1: number | null; z2: number | null }> = {};
  // Optional groups the technician did NOT enable (optional=true AND
  // enabled=false), keyed by repair_id → Set<stage_code>. Their photos must be
  // excluded from the report. Sourced from repair_stage in the SAME query as Z.
  const disabledStagesByRepair: Record<string, Set<string>> = {};
  const repairIdsForZ = [
    ...new Set(photos.map((p) => p.repairId).filter((id): id is string => Boolean(id))),
  ];
  if (repairIdsForZ.length > 0) {
    // One query to repair_stage per scope: Z1/Z2 (analisis_falla) AND the
    // optional/enabled flags for every stage, so we can drop disabled groups.
    const { data: stageRows } = await db
      .from('repair_stage')
      .select('repair_id, stage_code, optional, enabled, z1, z2')
      .in('repair_id', repairIdsForZ);
    for (const sr of (stageRows as unknown[]) ?? []) {
      const r = sr as Record<string, unknown>;
      const repairId = r.repair_id as string;
      if (!repairId) continue;
      const stageCode = (r.stage_code as string) ?? '';

      if (stageCode === 'analisis_falla' && !(repairId in failureZByRepair)) {
        failureZByRepair[repairId] = { z1: numOrNull(r.z1), z2: numOrNull(r.z2) };
      }

      // Hide rule: optional group that the technician did NOT enable.
      const optional = r.optional === true;
      const enabled = r.enabled == null ? true : r.enabled === true;
      if (optional && !enabled && stageCode) {
        (disabledStagesByRepair[repairId] ??= new Set<string>()).add(stageCode);
      }
    }
  }

  // Drop photos belonging to a disabled optional group (by repair_id + stage_code)
  // so the report reflects only the work actually executed (doc §3).
  photos = photos.filter((p) => {
    if (!p.repairId) return true;
    const disabled = disabledStagesByRepair[p.repairId];
    return !disabled || !disabled.has(p.stageCode);
  });

  // 6. Total man-hours (HH) — Σ(quote_item.labor_hours × coalesce(technicians,1))
  //    over the quote's items. null when there's no quote or no items.
  const totalHHP = (async () => {
  let totalHH: number | null = null;
  if (campaign.quote_id) {
    const { data: quoteItems } = await db
      .from('quote_item')
      .select('labor_hours, technicians')
      .eq('quote_id', campaign.quote_id);
    const items = (quoteItems as unknown[]) ?? [];
    if (items.length > 0) {
      totalHH = items.reduce((sum: number, it) => {
        const r = it as Record<string, unknown>;
        const hours = numOrNull(r.labor_hours) ?? 0;
        const techs = numOrNull(r.technicians) ?? 1;
        return sum + hours * techs;
      }, 0);
    }
  }
  return totalHH;
  })();

  // 7. "Informe realizado por" — the CURRENT authenticated user who generates the
  //    PDF (auth.uid → profiles), NOT the quote's quoted_by.
  const reportedByP = (async () => {
  let reportedBy = NA;
  try {
    const { data: authData } = await supabase.auth.getUser();
    const authUid = authData?.user?.id ?? null;
    if (authUid) {
      const { data: prof } = await db
        .from('profiles')
        .select('name, last_name')
        .eq('id', authUid)
        .single();
      if (prof) {
        reportedBy =
          fullName({ name: prof.name as string, last_name: prof.last_name as string | null }) || NA;
      }
    }
  } catch {
    reportedBy = NA;
  }
  return reportedBy;
  })();

  // 8. "Técnico(s) a cargo" — distinct technicians who performed the repairs,
  //    from the `repair` table filtered by the defect_id set we already have.
  let techniciansInCharge = '';
  if (defects.length > 0) {
    const defectIds = defects.map((d) => d.id).filter(Boolean);
    if (defectIds.length > 0) {
      const { data: repairRows } = await db
        .from('repair')
        .select('technician_id')
        .in('defect_id', defectIds);
      const techIds = [
        ...new Set(
          ((repairRows as unknown[]) ?? [])
            .map((r) => (r as Record<string, unknown>).technician_id as string)
            .filter(Boolean),
        ),
      ];
      if (techIds.length > 0) {
        const { data: techProfiles } = await db
          .from('profiles')
          .select('name, last_name')
          .in('id', techIds);
        const names = ((techProfiles as unknown[]) ?? [])
          .map((p) => {
            const r = p as Record<string, unknown>;
            return fullName({ name: r.name as string, last_name: r.last_name as string | null });
          })
          .filter(Boolean);
        techniciansInCharge = names.join(', ');
      }
    }
  }

  // 9. Per-repair category/progress/assigned-technician — read the 4 columns that
  //    already exist on the `repair` table, keyed by repair_id (the repair ids in
  //    scope come from the photos). The assigned technician name is resolved via
  //    profiles (id → name/last_name). This map is resolved AFTER the per-defect
  //    scope is applied (in generateAndDownloadRepairReport) so the report shows
  //    the values of the repair actually in scope.
  const repairProgressByRepairId: RepairPdfContext['repairProgressByRepairId'] = {};
  const repairIdsForProgress = [
    ...new Set(photos.map((p) => p.repairId).filter((id): id is string => Boolean(id))),
  ];
  if (repairIdsForProgress.length > 0) {
    const { data: repairRows } = await db
      .from('repair')
      .select('id, start_category, final_category, assigned_technician_id, progress_percent, blade_color')
      .in('id', repairIdsForProgress);

    // Resolve assigned technician names in one batch (id → fullName).
    const assignedTechIds = [
      ...new Set(
        ((repairRows as unknown[]) ?? [])
          .map((r) => (r as Record<string, unknown>).assigned_technician_id as string)
          .filter(Boolean),
      ),
    ];
    const techNameById: Record<string, string> = {};
    if (assignedTechIds.length > 0) {
      const { data: techProfiles } = await db
        .from('profiles')
        .select('id, name, last_name')
        .in('id', assignedTechIds);
      for (const tp of (techProfiles as unknown[]) ?? []) {
        const r = tp as Record<string, unknown>;
        const name = fullName({ name: r.name as string, last_name: r.last_name as string | null });
        if (r.id) techNameById[r.id as string] = name;
      }
    }

    for (const rr of (repairRows as unknown[]) ?? []) {
      const r = rr as Record<string, unknown>;
      const id = r.id as string;
      if (!id) continue;
      const assignedId = (r.assigned_technician_id as string) ?? null;
      repairProgressByRepairId[id] = {
        startCategory: numOrNull(r.start_category),
        finalCategory: numOrNull(r.final_category),
        progressPercent: numOrNull(r.progress_percent),
        assignedTechnicianName: assignedId ? techNameById[assignedId] || null : null,
        bladeColor: (r.blade_color as string) || null,
      };
    }
  }

  const signatureP = documentManagerSignatureService.getDataUrl((wf.manager_name as string) ?? '');
  const [blades, { technicianName, technicianEmail }, totalHH, reportedBy] = await Promise.all([
    bladesP,
    technicianP,
    totalHHP,
    reportedByP,
  ]);

  return {
    campaignName: (campaign.name as string) ?? NA,
    status: (campaign.status as string) ?? NA,
    createdAt: (campaign.created_at as string) ?? '',
    windFarmName: (wf.name as string) ?? NA,
    windFarmLocation: (wf.location as string) ?? NA,
    country: (wf.country as string) ?? '',
    client: (wf.client as string) ?? '',
    manufacturer: (turbine.manufacturer as string) ?? '',
    totalHH,
    reportedBy,
    techniciansInCharge,
    managerName: (wf.manager_name as string) ?? '',
    managerRole: (wf.manager_role as string) ?? '',
    managerSignature: await signatureP,
    turbineName: (turbine.name as string) ?? NA,
    turbineModel: (turbine.model as string) ?? NA,
    companyName: 'HG Windtec',
    technicianName,
    technicianEmail,
    repairStartedAt,
    repairCompletedAt,
    blades,
    defects,
    photos,
    failureZByRepair,
    bladeColor: null,
    finalCategory: null,
    progressPercent: null,
    assignedTechnicianName: null,
    repairProgressByRepairId,
  };
}

/**
 * Derives "Fecha inicio" / "Fecha fin" from the photos actually in scope:
 *   - startDate = captured_at of the photo of the SECOND distinct stage
 *     (stages ordered by stageOrder asc; index 1). First stage is "Etiqueta".
 *   - endDate   = captured_at of the photo of the LAST distinct stage
 *     (highest stageOrder present).
 * Within a stage, the chosen photo is the one with the lowest captureOrder
 * (tie-broken by the oldest capturedAt). Returns null when a date can't be
 * resolved so the caller can fall back to the view's repair dates / NA.
 */
function deriveStageDates(photos: RepairPhotoForPdf[]): {
  startDate: string | null;
  endDate: string | null;
} {
  const withDate = photos.filter((p) => p.capturedAt);
  if (withDate.length === 0) return { startDate: null, endDate: null };

  // Distinct stageOrders present, ascending.
  const stageOrders = [...new Set(withDate.map((p) => p.stageOrder))].sort((a, b) => a - b);

  // Pick the "representative" photo of a given stageOrder: lowest captureOrder,
  // tie-broken by oldest capturedAt.
  const pickPhoto = (order: number): RepairPhotoForPdf | null => {
    const inStage = withDate.filter((p) => p.stageOrder === order);
    if (inStage.length === 0) return null;
    return inStage.reduce((best, p) => {
      if (p.captureOrder !== best.captureOrder) {
        return p.captureOrder < best.captureOrder ? p : best;
      }
      const pt = new Date(p.capturedAt as string).getTime();
      const bt = new Date(best.capturedAt as string).getTime();
      return pt < bt ? p : best;
    });
  };

  const secondStageOrder = stageOrders.length >= 2 ? stageOrders[1] : undefined;
  const lastStageOrder = stageOrders[stageOrders.length - 1];

  const startPhoto = secondStageOrder != null ? pickPhoto(secondStageOrder) : null;

  // End = most recent photo of the last stage (captured_at desc).
  const lastStagePhotos = withDate.filter((p) => p.stageOrder === lastStageOrder);
  const endPhoto =
    lastStagePhotos.length > 0
      ? lastStagePhotos.reduce((latest, p) => {
          const pt = new Date(p.capturedAt as string).getTime();
          const lt = new Date(latest.capturedAt as string).getTime();
          return pt > lt ? p : latest;
        })
      : null;

  return {
    startDate: startPhoto?.capturedAt ?? null,
    endDate: endPhoto?.capturedAt ?? null,
  };
}

// ─── PDF Renderers ──────────────────────────────────────────────────────────

function addSectionTitle(doc: jsPDF, title: string, y: number): number {
  const [r, g, b] = hexToRgb(COLOR_PRIMARY);
  doc.setTextColor(r, g, b);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(title, MARGIN, y);
  doc.setTextColor(0, 0, 0);
  return y + 8;
}

/**
 * Cover page (page 1). Ported EXACTLY from the inspection cover in
 * ExportPanel.tsx (handleGeneratePDF → "PAGE 1: Cover"), so the repair cover is
 * faithful to the real inspection cover, with two differences:
 *   - the hero image is `/repairs.png` instead of `/portada.png`
 *   - the title's second line is "Informe de Reparación"
 *
 * Layout: full-page hero image with the green overlay (rgba(90,143,90,0.55))
 * baked into a canvas → CORE Insight logo (core-insight-logo.png) top-left →
 * two-line right-aligned white title (30pt bold) in the lower half →
 * right-aligned white subtitles (14pt: wind farm, turbine, repair date) →
 * two-column white footer (no white band, no environmental note).
 *
 * All subtitle data comes from BD (windFarmName / turbineName / repair date).
 */
/** /repairs.png with the green overlay baked in (JPEG data URL), or null. */
async function buildCoverBase64(): Promise<string | null> {
  const heroImg = new Image();
  heroImg.crossOrigin = 'anonymous';
  const heroLoaded = await new Promise<boolean>((resolve) => {
    heroImg.onload = () => resolve(true);
    heroImg.onerror = () => resolve(false);
    heroImg.src = '/repairs.png';
  });
  if (!heroLoaded || heroImg.naturalWidth === 0) return null;
  const canvas = document.createElement('canvas');
  canvas.width = heroImg.naturalWidth;
  canvas.height = heroImg.naturalHeight;
  const cctx = canvas.getContext('2d')!;
  // Draw the original image, then bake the green overlay on top.
  cctx.drawImage(heroImg, 0, 0);
  cctx.fillStyle = 'rgba(90, 143, 90, 0.55)';
  cctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.92);
}
async function renderCoverPage(doc: jsPDF, ctx: RepairPdfContext) {
  // Local constants matching ExportPanel for pixel-faithful fidelity.
  const pageW = PAGE_WIDTH; // 210
  const pageH = PAGE_HEIGHT; // 297
  const margin = 20; // ExportPanel uses 20 on the cover (not MARGIN=14)

  // 1) Full-page hero image with the green overlay BAKED into a canvas
  //    (same approach as inspection: no GState, no opaque top band).
  let coverImageLoaded = false;
  try {
    coverCache ??= buildCoverBase64();
    const coverBase64 = await coverCache;
    if (coverBase64) {
      doc.addImage(coverBase64, 'JPEG', 0, 0, pageW, pageH);
      coverImageLoaded = true;
    } else {
      coverCache = null; // retry next time
    }
  } catch (e) {
    coverCache = null;
    console.warn('[repairReportPdf] Could not load repairs.png:', e);
  }
  if (!coverImageLoaded) {
    // Fallback: solid green rectangle (top 70% of the page).
    const [r, g, b] = hexToRgb(COLOR_COVER_BG);
    doc.setFillColor(r, g, b);
    doc.rect(0, 0, pageW, pageH * 0.7, 'F');
  }

  // 2) CORE Insight logo (core-insight-logo.png) in the top-left corner.
  try {
    const resp = await fetch('/core-insight-logo.png');
    if (resp.ok) {
      const arrayBuffer = await resp.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]!);
      }
      const logoBase64 = 'data:image/png;base64,' + btoa(binary);
      doc.addImage(logoBase64, 'PNG', margin, 15, 60, 20);
    }
  } catch (e) {
    console.warn('[repairReportPdf] Could not load core-insight-logo.png:', e);
  }

  // 3) Title — two lines, right-aligned, 30pt bold white, in the lower half.
  doc.setFontSize(30);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  const titleLines = ['Palas de turbina eólica', 'Informe de Reparación'];
  let titleY = pageH * 0.73;
  for (const line of titleLines) {
    doc.text(line, pageW - margin, titleY, { align: 'right' });
    titleY += 11;
  }

  // 4) Subtitles — right-aligned, 14pt white: wind farm, turbine, repair date.
  const repairDateSource = ctx.repairCompletedAt || ctx.repairStartedAt || ctx.createdAt;
  const dateStr = formatDateShortCL(repairDateSource);

  doc.setFontSize(14);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(255, 255, 255);
  doc.text(ctx.windFarmName, pageW - margin, titleY + 6, { align: 'right' });
  doc.text(`Turbina: ${ctx.turbineName}`, pageW - margin, titleY + 14, { align: 'right' });
  doc.text(dateStr, pageW - margin, titleY + 22, { align: 'right' });

  // 5) Footer — two columns, white text, no white band, no environmental note.
  const footerStartY = pageH - 15;
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(255, 255, 255);
  doc.text('Generado por', margin + 10, footerStartY);
  // Same value as the "Informe realizado por" field (the authenticated user who
  // generates the PDF), not the wind farm name.
  doc.text(ctx.reportedBy, margin + 10, footerStartY + 5);
  doc.text('Con tecnología', pageW - margin - 10, footerStartY, { align: 'right' });
  doc.text('CORE Insight', pageW - margin - 10, footerStartY + 5, { align: 'right' });

  doc.setTextColor(0, 0, 0);
}

function renderGeneralData(doc: jsPDF, ctx: RepairPdfContext): number {
  // General data starts on its own page (page 2), after the cover.
  doc.addPage();

  // Section band header.
  const [r, g, b] = hexToRgb(COLOR_PRIMARY);
  doc.setFillColor(r, g, b);
  doc.rect(0, 0, PAGE_WIDTH, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('INFORME DE REPARACIÓN, REALIZADA', PAGE_WIDTH / 2, 15, { align: 'center' });
  doc.text('MEDIANTE ACCESO DE CUERDAS', PAGE_WIDTH / 2, 24, { align: 'center' });
  doc.setTextColor(0, 0, 0);

  let y = 44;

  // Año — prefer repair dates from BD, fall back to campaign createdAt.
  const anioSource = ctx.repairCompletedAt || ctx.repairStartedAt || ctx.createdAt;
  const anioReporte = anioSource ? String(new Date(anioSource).getFullYear()) : NA;

  // Palas en reparación — SERIAL NUMBERS of the blades involved (not the position).
  // Prefer the blades that have defects being repaired; fall back to all turbine
  // blades. Uses serial_number; if a serial is null, falls back to its position.
  const defectBladePositions = new Set(
    ctx.defects.map((d) => d.bladePosition).filter((p) => p && p > 0),
  );
  const bladesForRepair = defectBladePositions.size > 0
    ? ctx.blades.filter((bl) => defectBladePositions.has(bl.position))
    : ctx.blades;
  const bladeSerials = bladesForRepair
    .map((bl) => bl.serialNumber || `Pala ${BLADE_LABELS[bl.position] || bl.position}`)
    .filter(Boolean);
  const bladesInRepair = bladeSerials.length > 0 ? bladeSerials.join(', ') : NA;

  // "Categoría de inicio" = CATEGORY (severity) OF THE DEFECT in scope — NOT
  // repair.start_category. The report is scoped to a single defect/repair
  // (data.defectId), so ctx.defects already holds the scoped defect(s). Use the
  // first (and normally only) scoped defect's severity. NA when absent.
  const startCategoryFromDefect = ctx.defects.find((d) => d.severity != null)?.severity ?? null;

  // Estado turbina ANTES — defect type(s) + category, e.g. "Grieta (Cat 3), ...".
  const stateBefore = ctx.defects.length > 0
    ? ctx.defects
        .map((d) => {
          // Composed defect name (type + number-identifier, doc §6) + category.
          const label = composeDefectName(d.type, d.defectNumber, d.defectIdentifier);
          return d.severity != null ? `${label} (Cat ${d.severity})` : label;
        })
        .join(', ')
    : NA;

  autoTable(doc, {
    startY: y,
    head: [['Datos generales', '']],
    body: [
      ['País', ctx.country || NA],
      ['Cliente', ctx.client || NA],
      ['Planta (P.E.)', ctx.windFarmName],
      ['Año', anioReporte],
      ['Fabricante', ctx.manufacturer || NA],
      ['Tipo de turbina', ctx.turbineModel],
      ['N° de turbina', ctx.turbineName],
      ['Estado turbina antes de la reparación', stateBefore],
      ['Estado turbina después de la reparación', ctx.defects.length > 0 ? 'Defecto reparado' : NA],
      ['Pala(s) en reparación', bladesInRepair],
      ['Fecha inicio', ctx.repairStartedAt ? formatDateES(ctx.repairStartedAt) : NA],
      // Fecha fin = repair.completed_at (set by the technician app on "Finalizar
      // reparación"). When the repair isn't finished yet (null), show an explicit
      // "Reparación sin finalizar" instead of N/A.
      ['Fecha fin', ctx.repairCompletedAt ? formatDateES(ctx.repairCompletedAt) : 'Reparación sin finalizar'],
      ['Daños reparados (cantidad)', String(ctx.defects.length)],
      ['Categoría de inicio', startCategoryFromDefect != null ? `Cat ${startCategoryFromDefect}` : NA],
      ['Categoría final', ctx.finalCategory != null ? `Cat ${ctx.finalCategory}` : NA],
      ['Porcentaje de avance', ctx.progressPercent != null ? `${ctx.progressPercent}%` : NA],
      ['Informe realizado por', ctx.reportedBy],
      ['Técnico(s) a cargo', ctx.assignedTechnicianName || NA],
    ],
    theme: 'grid',
    headStyles: { fillColor: COLOR_HEADER_TABLE, textColor: [255, 255, 255], fontSize: 9, fontStyle: 'bold' },
    bodyStyles: { fontSize: 8 },
    styles: { cellPadding: 2.5 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 78 } },
    margin: { left: MARGIN, right: MARGIN },
  });

  y = (doc as JsPDFWithAutoTable).lastAutoTable?.finalY ?? y + 60;
  y += 8;

  // Blade data
  y = addSectionTitle(doc, 'Datos del Aspa', y);
  autoTable(doc, {
    startY: y,
    head: [['Campo', 'Valor']],
    body: [
      ['Largo', ctx.blades[0]?.lengthMeters != null ? `${ctx.blades[0]!.lengthMeters} m` : NA],
      ['Color', ctx.bladeColor || NA],
      ['Serie Pala A', ctx.blades.find((b) => b.position === 1)?.serialNumber || NA],
      ['Serie Pala B', ctx.blades.find((b) => b.position === 2)?.serialNumber || NA],
      ['Serie Pala C', ctx.blades.find((b) => b.position === 3)?.serialNumber || NA],
    ],
    theme: 'grid',
    headStyles: { fillColor: COLOR_HEADER_TABLE, textColor: [255, 255, 255], fontSize: 9, fontStyle: 'bold' },
    bodyStyles: { fontSize: 8 },
    styles: { cellPadding: 2.5 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 } },
    margin: { left: MARGIN, right: MARGIN },
  });


  // Findings — on its own page (page 3), starting clean at the top.
  doc.addPage();
  y = 28;
  y = addSectionTitle(doc, 'Hallazgos', y);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const findings = ctx.defects.length > 0
    ? `Se identificaron ${ctx.defects.length} daño(s) a reparar en la turbina ${ctx.turbineName}.`
    : 'Sin hallazgos registrados.';
  const findingsLines = doc.splitTextToSize(findings, PAGE_WIDTH - 2 * MARGIN);
  doc.text(findingsLines, MARGIN, y);
  // Advance y past the findings text so "Diseño de la pala" can be drawn
  // right below it on the SAME page.
  y += Array.isArray(findingsLines) ? findingsLines.length * 5 : 5;
  // NOTE: "Diseño de la pala" now renders on this same page (page 3), below
  // the findings text (renderBladeDesignPage receives this y). "Categorización
  // de Daños" still follows on its own page (renderDamageCategorizationPage).
  return y;
}

/**
 * "Categorización de Daños" table — replicates the inspection report
 * categorization table. Rendered on its own page right AFTER the dedicated
 * "Diseño de la pala" page (order: datos generales → Diseño de la pala →
 * Categorización de Daños).
 */
function renderDamageCategorizationPage(doc: jsPDF) {
  doc.addPage();
  const y = addSectionTitle(doc, 'Categorización de Daños', 28);

  const catRows: string[][] = [
    ['1', 'Cosmetica', 'Daño superficial sin impacto estructural', 'Turbina continua en operación. Sin acción requerida.'],
    ['2', 'Menor', 'Daño menor con bajo riesgo', 'Turbina continua en operación. Planificar solo si hay otros daños a reparar. En caso de no realizar reparación, monitorear anualmente.'],
    ['3', 'Moderada', 'Daño menor, sin compromiso estructural.', 'Turbina continua en operación. Planificar reparacion de daños en los proximos 3 meses. En caso de no realizar reparación, monitorear cada 3 meses.'],
    ['4', 'Mayor', 'Daño significativo sin compromiso de operación de la turbina durante los proximos 3 meses. Requiere pronta atención.', 'Turbina continua en operación. Requiere soporte tecnico especializado de palas y planificar reparacion de daños inmediata. En caso de no realizar reparacion, monitorear mensualmente.'],
    ['5', 'Critico', 'Daño severo que requiere accion inmediata.', 'Detener inmediata el Aerogenerador. ¡Seguridad no garantizada! Reparación urgente.'],
  ];

  autoTable(doc, {
    startY: y,
    head: [['Cat', 'Severidad', 'Tipo de daño', 'Acción requerida']],
    body: catRows,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [160, 160, 160], textColor: 255, fontStyle: 'bold' },
    bodyStyles: { textColor: [0, 0, 0] },
    margin: { left: MARGIN, right: MARGIN },
    didParseCell: (data: CellHookData) => {
      if (data.section === 'body') {
        const rawRow = data.row.raw as unknown as unknown[];
        const catNum = parseInt(rawRow[0] as string, 10);
        // Row colors (teal 1-2, amber 3, orange 4, red 5) — shared constant.
        if (CATEGORY_COLORS[catNum]) {
          data.cell.styles.fillColor = CATEGORY_COLORS[catNum];
          data.cell.styles.textColor = [255, 255, 255];
        }
        if (data.column.index === 0) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fontSize = 14;
        }
        if (data.column.index === 1) {
          data.cell.styles.fontStyle = 'bold';
        }
      }
      if (data.section === 'head') {
        data.cell.styles.fillColor = [160, 160, 160];
        data.cell.styles.textColor = [255, 255, 255];
      }
    },
  });
}

/**
 * "Diseño de la pala" — the blade definitions diagram from the static asset
 * public/blade_design.png, drawn BELOW `startY` on the current page (same page
 * as "Hallazgos"). Centered horizontally and within the remaining vertical
 * space, aspect ratio preserved. Fallback: no-op if the image fails to load.
 */
async function renderBladeDesignPage(doc: jsPDF, startY: number) {
  const titleY = addSectionTitle(doc, 'Diseño de la pala', startY);
  const base64 = await loadImageAsBase64(`${window.location.origin}/blade_design.png`);
  if (!base64) return;
  try {
    const availW = PAGE_WIDTH - 2 * MARGIN;
    const availH = PAGE_HEIGHT - titleY - MARGIN;
    let drawW = availW;
    let drawH = availH;
    const props = doc.getImageProperties(base64);
    if (props && props.width && props.height) {
      const ratio = props.width / props.height;
      drawH = drawW / ratio;
      if (drawH > availH) {
        drawH = availH;
        drawW = drawH * ratio;
      }
    }
    const x = (PAGE_WIDTH - drawW) / 2;
    // Place the image RIGHT BELOW the title (small gap), not vertically centered
    // in the remaining space — centering left a big empty gap under the title.
    const y = titleY + 4;
    doc.addImage(base64, 'PNG', x, y, drawW, drawH);
  } catch {
    // leave the space blank if the image can't be drawn
  }
}

/**
 * Renders the detail table for a single photo block, replicating the client's
 * HG Windtec image: 4-column label/value grid built with autoTable colSpans and
 * per-cell fill colors (labels gray, values white). Every value comes from BD.
 * Returns the finalY after the table.
 */
function renderBlockTable(
  doc: jsPDF,
  startY: number,
  defect: DefectForPdf | null,
  photo: RepairPhotoForPdf,
  bladeLabel: string,
  failureZ: { z1: number | null; z2: number | null } | null,
): number {
  // Prefer the defect date context; fall back to captured/completed dates (BD).
  const fecha = formatDateBlock(photo.capturedAt || photo.repairCompletedAt);
  const serie = defect?.bladeSerial || '';
  const turbina = photo.turbineName || '';
  const marks = sideMarks(defect?.side || photo.bladeSide);
  const ancho = defect?.widthCm != null ? `${defect.widthCm}mm` : '';
  const descripcion = photo.stageLabel || '';

  // Z1/Z2 come from the analisis_falla stage (BD). Empty when not entered.
  const z1 = failureZ?.z1 ?? null;
  const z2 = failureZ?.z2 ?? null;
  const z1Str = z1 != null ? `${z1}mm` : '';
  const z2Str = z2 != null ? `${z2}mm` : '';
  // Largo = |z1 - z2| (the span between both Z marks). Only when both present.
  const largo = z1 != null && z2 != null ? `${Math.abs(z1 - z2)}mm` : '';
  // Ubicación del daño = (z1 + z2) / 2 (midpoint between both Z marks).
  const ubicacionDanio = z1 != null && z2 != null ? `${(z1 + z2) / 2}mm` : '';

  // autoTable cell type: [text, fill]. Labels use gray bg + bold black; values
  // use white bg. Fields with no BD data render as '' (empty), never invented.
  const labelStyle = { fillColor: COLOR_BLOCK_LABEL_BG, textColor: COLOR_BLOCK_LABEL_TEXT, fontStyle: 'bold' as const };
  const valueStyle = { fillColor: COLOR_BLOCK_VALUE_BG, textColor: [0, 0, 0] as RGB };

  const L = (text: string) => ({ content: text, styles: labelStyle });
  const V = (text: string) => ({ content: text, styles: valueStyle });

  const colW = (PAGE_WIDTH - 2 * MARGIN) / 4;
  autoTable(doc, {
    startY,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2, lineColor: [180, 180, 180], lineWidth: 0.2, halign: 'center', valign: 'middle' },
    columnStyles: {
      0: { cellWidth: colW },
      1: { cellWidth: colW },
      2: { cellWidth: colW },
      3: { cellWidth: colW },
    },
    margin: { left: MARGIN, right: MARGIN },
    body: [
      // Row 1 — labels
      [L('Fecha:'), L('Número de aspa:'), L('Serie del Aspa:'), L('Turbina:')],
      // Row 1 — values
      [V(fecha), V(`Pala ${bladeLabel}`), V(serie), V(turbina)],
      // Row 2 — labels
      [L('Lado de Alta (PS):'), L('Lado de Baja (SS):'), L('B. Ataque (LE):'), L('B. Salida (TE):')],
      // Row 2 — values (X marks from BD side; others empty)
      [V(marks.ladoAlta), V(marks.ladoBaja), V(marks.bAtaque), V(marks.bSalida)],
      // Row 3 — labels
      [L('Z1:'), L('Largo:'), L('Z2:'), L('Ubicación del daño:')],
      // Row 3 — values (Z1/Z2 from analisis_falla; largo = (z1+z2)/2; ubicación = distance_from_root)
      [V(z1Str), V(largo), V(z2Str), V(ubicacionDanio)],
      // Row 4 — labels
      [L('Ancho:'), L('BA2:'), { content: 'Reparación:', colSpan: 2, styles: labelStyle }],
      // Row 4 — values (BA2 empty; Reparación default 'Externa' per client example)
      [V(ancho), V(''), { content: 'Externa', colSpan: 2, styles: valueStyle }],
      // Descripción — full-width label centered, then full-width value centered = stage_label
      [{ content: 'Descripción:', colSpan: 4, styles: { ...labelStyle, halign: 'center' as const } }],
      [{ content: descripcion, colSpan: 4, styles: { ...valueStyle, halign: 'center' as const } }],
    ],
  });

  return (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? startY + 60;
}

/**
 * Renders one blade separator page, then one BLOCK PER SELECTED PHOTO
 * (each on its own page): bicolor header + detail table + one large photo.
 * Damage index (#n) = the defect's index within the blade.
 */
async function renderBladeSection(doc: jsPDF, ctx: RepairPdfContext, bladePosition: number) {
  const label = BLADE_LABELS[bladePosition] || String(bladePosition);
  const bladeDefects = ctx.defects.filter((d) => d.bladePosition === bladePosition);

  // Photos of this blade = photos whose defect belongs to this blade position.
  const bladeDefectIds = new Set(bladeDefects.map((d) => d.id));
  const bladePhotos = ctx.photos
    .filter((p) => p.defectId != null && bladeDefectIds.has(p.defectId))
    .sort((a, b) => a.stageOrder - b.stageOrder || byReportOrder(a, b));

  if (bladePhotos.length === 0) return;

  // Separator page
  doc.addPage();
  doc.setTextColor(...hexToRgb(COLOR_PRIMARY));
  doc.setFontSize(40);
  doc.setFont('helvetica', 'bold');
  doc.text(`PALA ${label}`, PAGE_WIDTH / 2, PAGE_HEIGHT / 2, { align: 'center' });
  doc.setTextColor(0, 0, 0);

  // Group photos by defect (in blade defect order), then render blocks.
  for (const defect of bladeDefects) {
    const photosForDefect = bladePhotos.filter((p) => p.defectId === defect.id);

    for (const photo of photosForDefect) {
      doc.addPage();

      // 1. Bicolor header row: left gray "Pala X ~ Daño #n", right orange category.
      //    The LEFT cell (long damage name) gets 65% of the width; the RIGHT cell
      //    (short "Categoría del daño: N") gets 35% so the name doesn't collide
      //    with the orange cell.
      const headerY = 20;
      const headerH = 9;
      const totalHeaderW = PAGE_WIDTH - 2 * MARGIN;
      const leftW = totalHeaderW * 0.65;
      const rightW = totalHeaderW * 0.35;
      const HEADER_PAD = 3;

      // Left cell — gray bg, black bold.
      doc.setFillColor(...COLOR_BLOCK_LABEL_BG);
      doc.rect(MARGIN, headerY, leftW, headerH, 'F');
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      // Compose the defect name (type + number-identifier, doc §6),
      // e.g. "Pala A · Grieta A27-XYZ".
      const defectName = composeDefectName(defect.type, defect.defectNumber, defect.defectIdentifier);
      const headerLeft = defectName
        ? `Pala ${label} · ${defectName}`
        : `Pala ${label}`;
      // Dynamically shrink the left font (11 → min 7) until it fits in leftW.
      let leftFontSize = 11;
      doc.setFontSize(leftFontSize);
      while (leftFontSize > 7 && doc.getTextWidth(headerLeft) > leftW - HEADER_PAD * 2) {
        leftFontSize -= 0.5;
        doc.setFontSize(leftFontSize);
      }
      doc.text(headerLeft, MARGIN + HEADER_PAD, headerY + headerH / 2 + 1.5);

      // Right cell — bg color by category (same palette as the "Categorización
      // de Daños" table), white bold. Fixed at fontSize 11.
      doc.setFillColor(...categoryColor(defect.severity));
      doc.rect(MARGIN + leftW, headerY, rightW, headerH, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(11);
      const categoria = defect.severity != null ? String(defect.severity) : '';
      doc.text(`Categoría del daño: ${categoria}`, MARGIN + leftW + HEADER_PAD, headerY + headerH / 2 + 1.5);
      doc.setTextColor(0, 0, 0);

      // 2. Detail table (4-column label/value grid). Z1/Z2 come from the photo's
      //    repair (analisis_falla stage); damage location = (z1 + z2) / 2.
      const failureZ = photo.repairId ? (ctx.failureZByRepair[photo.repairId] ?? null) : null;
      const tableY = renderBlockTable(doc, headerY + headerH, defect, photo, label, failureZ);

      // 3. One large photo, margin-to-margin, filling the lower half of the page.
      const imgTop = tableY + 6;
      const imgW = PAGE_WIDTH - 2 * MARGIN;
      const imgBottom = PAGE_HEIGHT - 16; // leave room for footer
      const imgH = Math.max(0, imgBottom - imgTop);
      if (imgH > 20) {
        const base64 = await loadImageAsBase64(photo.url);
        if (base64) {
          try {
            doc.addImage(base64, 'JPEG', MARGIN, imgTop, imgW, imgH);
          } catch {
            // skip broken image
          }
        }
      }
    }
  }
}

function renderSignaturePage(doc: jsPDF, ctx: RepairPdfContext) {
  doc.addPage();
  let y = addSectionTitle(doc, 'Derechos de informe:', 30);
  y += 6;

  // Legal / rights text — verbatim client text. The "finalidad" (project name)
  // is DYNAMIC, sourced from the wind farm (BD).
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(40, 40, 40);
  const legal =
    `\u201CEl cliente reconoce los derechos de Propiedad Intelectual del prestador sobre todo el ` +
    `desarrollo intelectual del reporte técnico suministrado, tanto el objeto final del mismo como el ` +
    `conjunto de documentos, diagramas, fotos, tablas, esquemas y demás elementos previos que lo ` +
    `conforman. El prestador cede su desarrollo únicamente para su uso personal físico o jurídico, sin ` +
    `exclusividad, por un tiempo determinado y únicamente para llevar a cabo la siguiente finalidad ` +
    `\u201CReparación de palas en turbina eólica en Proyecto Eólico ${ctx.windFarmName}\u201D, no quedando ` +
    `permitida en ningún caso su reproducción, cesión, venta, alquiler o préstamo, comprometiéndose el ` +
    `usuario, a título enunciativo y no limitativo, a no ceder su uso parcial o total de ninguna forma, ` +
    `así como a no divulgarlo, publicarlo, ni ponerlo de ninguna otra manera a disposición de otras ` +
    `personas. El prestador garantiza al cliente que el desarrollo es absolutamente original y que ` +
    `cuenta con la totalidad de los derechos de propiedad intelectual sobre el mismo, habiendo sido ` +
    `completamente desarrollado por el prestador. Por lo que se puede garantizar que éste y las ` +
    `herramientas con las que ha sido realizado no vulneran ninguna normativa, contrato, derecho, ` +
    `interés o propiedad de terceros.\u201D`;
  const legalLines = doc.splitTextToSize(legal, PAGE_WIDTH - 2 * MARGIN);
  doc.text(legalLines, MARGIN, y, { align: 'justify', maxWidth: PAGE_WIDTH - 2 * MARGIN });
  y += legalLines.length * 5 + 40;

  const lineW = 90;
  // Uploaded signature of the document manager, drawn just above the line
  // (inside the 40 mm gap left for it). No signature uploaded → the gap stays
  // blank for a handwritten signature, as before.
  if (ctx.managerSignature) {
    try {
      const maxW = lineW;
      const maxH = 34;
      const props = doc.getImageProperties(ctx.managerSignature);
      const ratio = props.width / props.height;
      let w = maxW;
      let h = w / ratio;
      if (h > maxH) {
        h = maxH;
        w = h * ratio;
      }
      doc.addImage(ctx.managerSignature, 'JPEG', MARGIN, y - 2 - h, w, h);
    } catch {
      /* unreadable image → leave the line blank */
    }
  }
  doc.setDrawColor(60, 60, 60);
  doc.setLineWidth(0.4);
  doc.line(MARGIN, y, MARGIN + lineW, y);
  y += 6;

  // Manager name + role BELOW the line — both DYNAMIC from BD (wind_farm).
  if (ctx.managerName) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text(ctx.managerName, MARGIN, y);
    y += 5;
  }
  if (ctx.managerRole) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(90, 90, 90);
    doc.text(ctx.managerRole.toUpperCase(), MARGIN, y);
  }
  doc.setTextColor(0, 0, 0);
}

function addFooters(doc: jsPDF, windFarmName: string) {
  const totalPages = doc.getNumberOfPages();
  const footMargin = 20; // matches ExportPanel internal footer margin
  // Page 1 is the cover (its own footer). Internal footer starts on page 2,
  // replicating the inspection report footer (ExportPanel addHeaderFooter):
  // separator line + wind farm (left) / page number (center) / CORE Insight (right).
  for (let i = 2; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(200, 200, 200);
    doc.line(footMargin, PAGE_HEIGHT - 16, PAGE_WIDTH - footMargin, PAGE_HEIGHT - 16);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120, 120, 120);
    doc.text(windFarmName, footMargin, PAGE_HEIGHT - 10);
    doc.text(`${i}`, PAGE_WIDTH / 2, PAGE_HEIGHT - 10, { align: 'center' });
    doc.text('CORE Insight', PAGE_WIDTH - footMargin, PAGE_HEIGHT - 10, { align: 'right' });
    doc.setTextColor(0, 0, 0);
  }
}

// ─── Persisted-report helpers ─────────────────────────────────────────────────

/**
 * Given a list of repair_ids, returns the set of ids that ALREADY have a
 * persisted report (type='repair') in the `report` table — used by the UI to
 * decide whether to show "Generate report" vs "Download report".
 * A row only counts when its storage_path is a real upload (not 'pending/').
 */
export async function getRepairsWithReport(repairIds: string[]): Promise<Set<string>> {
  const ids = [...new Set(repairIds.filter(Boolean))];
  if (ids.length === 0) return new Set();
  try {
    const { data } = await db
      .from('report')
      .select('reference_id, storage_path')
      .eq('type', 'repair')
      .in('reference_id', ids);
    const withReport = new Set<string>();
    for (const row of (data as { reference_id: string; storage_path: string | null }[]) ?? []) {
      if (row.storage_path && !row.storage_path.startsWith('pending/')) {
        withReport.add(row.reference_id);
      }
    }
    return withReport;
  } catch {
    return new Set();
  }
}

/**
 * Opens the PREVIOUSLY persisted repair report for a repair_id in a new tab,
 * without regenerating it. Resolves the most recent record's storage_path from
 * the `report` table and opens its public URL. Returns true when it opened a
 * report, false when none was available (so the caller can fall back).
 */
export async function downloadPersistedRepairReport(repairId: string): Promise<boolean> {
  if (!repairId) return false;
  try {
    const { data } = await db
      .from('report')
      .select('storage_path, generated_at')
      .eq('reference_id', repairId)
      .eq('type', 'repair')
      .order('generated_at', { ascending: false });
    const latest = ((data as { storage_path: string | null }[]) ?? []).find(
      (r) => !!r.storage_path && !r.storage_path.startsWith('pending/'),
    );
    if (!latest?.storage_path) return false;
    // The `reports` bucket is PRIVATE → use a signed URL instead of a public one.
    const { data: urlData } = await supabase.storage
      .from('reports')
      .createSignedUrl(latest.storage_path, 3600);
    if (urlData?.signedUrl) {
      window.open(urlData.signedUrl, '_blank');
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

// ─── Main Export ──────────────────────────────────────────────────────────────

/**
 * Generate and download the repair report PDF (HG Windtec format).
 * Uses jsPDF + autoTable following reportPdf.service.ts patterns.
 */
export async function generateAndDownloadRepairReport(
  data: RepairReportData,
): Promise<{ blob: Blob; repairId: string | null; filename: string }> {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !session) {
    throw new Error('Sesión expirada. Por favor inicie sesión nuevamente.');
  }

  // Warm static assets (cover, blade design) in parallel with the data load.
  coverCache ??= buildCoverBase64();
  const staticWarm = Promise.all([
    coverCache.catch(() => null),
    loadImageAsBase64(`${window.location.origin}/blade_design.png`),
  ]);

  const fullCtx = await getRepairDataCached(data.campaignId);

  // When a defectId is provided, scope the report to that SINGLE repair/defect
  // node. NOTE: the RepairWorkflow UI identifies each defect node by repair_id,
  // so `data.defectId` actually carries a repair_id. Filter the photos by
  // repairId, then keep only the defects those photos point to — this preserves
  // ALL stages + detail tables + photos of that defect (nothing is dropped).
  let ctx: RepairPdfContext = { ...fullCtx };
  if (data.defectId) {
    const scopedPhotos = fullCtx.photos.filter((p) => p.repairId === data.defectId);
    const scopedDefectIds = new Set(
      scopedPhotos.map((p) => p.defectId).filter((id): id is string => id != null),
    );
    ctx = {
      ...fullCtx,
      // Keep the defects referenced by the scoped photos (fallback: all if the
      // photos couldn't resolve a defect_id, so the block still renders).
      defects: scopedDefectIds.size > 0
        ? fullCtx.defects.filter((d) => scopedDefectIds.has(d.id))
        : fullCtx.defects,
      photos: scopedPhotos,
    };
  }

  // Resolve "Categoría de inicio/final", "Porcentaje de avance" and "Técnico(s) a
  // cargo" OVER THE FINAL SCOPED CONTEXT. These come from the `repair` row in
  // scope (repair.start_category / final_category / progress_percent /
  // assigned_technician_id). The scoped repair_id is data.defectId (which is a
  // repair_id) or, as a fallback, the first repairId present in the scoped photos.
  // When several repairs are in scope (full-campaign report), use the first repair
  // that has a non-null value for each field.
  const scopedRepairIds = [
    ...new Set(
      [data.defectId, ...ctx.photos.map((p) => p.repairId)].filter(
        (id): id is string => Boolean(id),
      ),
    ),
  ];
  for (const rid of scopedRepairIds) {
    const prog = ctx.repairProgressByRepairId[rid];
    if (!prog) continue;
    if (ctx.finalCategory == null && prog.finalCategory != null) ctx.finalCategory = prog.finalCategory;
    if (ctx.progressPercent == null && prog.progressPercent != null) ctx.progressPercent = prog.progressPercent;
    if (ctx.assignedTechnicianName == null && prog.assignedTechnicianName != null) {
      ctx.assignedTechnicianName = prog.assignedTechnicianName;
    }
    // "Color" (Datos del Aspa) = repair.blade_color, cached in the DB. It is
    // produced ONCE in the background on the repair screen (RepairWorkflow) via
    // in-browser OCR of the coating-method label; the report NEVER runs OCR, it
    // only reads this value. Use the first repair in scope that has it.
    if (ctx.bladeColor == null && prog.bladeColor != null) ctx.bladeColor = prog.bladeColor;
  }

  // "Fecha inicio" is derived from the photo of the 2nd distinct stage (by
  // stageOrder), falling back to the view's repair_started_at. "Fecha fin"
  // is NOT derived from photos: it must be repair.completed_at (set by the
  // technician app on "Finalizar reparación"), already in ctx.repairCompletedAt
  // from the view. When the repair isn't finished yet it stays null → N/A.
  const { startDate } = deriveStageDates(ctx.photos);
  ctx.repairStartedAt = startDate ?? ctx.repairStartedAt;

  // "Color" (Datos del Aspa) is already resolved above from repair.blade_color
  // (cached in the DB by the background OCR on the repair screen). The report
  // NEVER runs OCR — it only reads the cached value.

  // Download + compress every photo that will be drawn, in parallel (bounded),
  // instead of one-by-one while building each page.
  const renderedDefectIds = new Set(ctx.defects.map((d) => d.id));
  await Promise.all([
    staticWarm,
    prefetchImages(
      [...ctx.photos]
        .filter((p) => p.defectId != null && renderedDefectIds.has(p.defectId))
        .sort((a, b) => a.stageOrder - b.stageOrder || byReportOrder(a, b))
        .map((p) => p.url),
    ),
  ]);

  const doc = new jsPDF('p', 'mm', 'a4');

  // 1. Cover page (page 1): repairs.png hero + title + subtitles + CORE Insight logo.
  await renderCoverPage(doc, ctx);

  // 1b. General data + blade data + findings (page 2 onwards).
  const afterFindingsY = renderGeneralData(doc, ctx);

  // 1c. "Diseño de la pala" — drawn on the SAME page as "Hallazgos", below the
  //     findings text (small gap), then the "Categorización de Daños" table on
  //     its own page right after.
  //     Order: datos generales -> Hallazgos + Diseño de la pala -> Categorización de Daños.
  await renderBladeDesignPage(doc, afterFindingsY + 6);
  renderDamageCategorizationPage(doc);

  // 2. Per-blade sections. One block page per SELECTED photo, grouped by blade.
  //    Combine turbine blade positions with any defect blade positions (incl. 0
  //    when defect→inspection→blade couldn't be resolved) so no photos are lost.
  const bladePositions = [
    ...new Set([
      ...ctx.blades.map((b) => b.position),
      ...ctx.defects.map((d) => d.bladePosition),
    ]),
  ].sort((a, b) => a - b);

  for (const pos of bladePositions) {
    await renderBladeSection(doc, ctx, pos);
  }

  // 3. Signature + legal page
  renderSignaturePage(doc, ctx);

  // 4. Footers on all pages
  addFooters(doc, ctx.windFarmName);

  const dateStr = formatDateES(ctx.createdAt).replace(/\//g, '-');
  const filename = `Informe_Reparacion_${ctx.turbineName}_${dateStr}.pdf`.replace(/\s+/g, '_');

  // Capturar el blob UNA sola vez, ANTES de descargar (patrón de inspección,
  // ExportPanel.tsx). Sacar el blob del doc antes de cualquier mutación evita el
  // problema de obtenerlo tras doc.save() y permite reutilizarlo para persistir.
  const blob = doc.output('blob') as Blob;

  // Descargar inmediatamente desde el blob capturado (equivalente a doc.save,
  // sin mutar el doc antes de obtener el blob).
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);

  // NO persistimos aquí. Un IIFE/promise dentro de un service se trunca cuando
  // esta función retorna (no está anclado a ningún componente React montado).
  // Devolvemos el blob + repairId + filename para que el COMPONENTE montado
  // (RepairWorkflow) dispare la persistencia en un IIFE background — exactamente
  // como hace ExportPanel en inspección (el componente sigue montado mientras el
  // usuario está en la pantalla, así el upload+insert completan aunque tarden).
  const repairId = data.defectId ?? null;
  return { blob, repairId, filename };
}

/**
 * Upload the generated repair PDF to the `reports` storage bucket and upsert a
 * row in the `report` table (type='repair', reference_id=repairId). Before
 * inserting, it removes any previous repair report for the same repairId so
 * only the most recent one remains — mirroring the inspection flow.
 * Best-effort: any error is swallowed so the on-the-fly download is unaffected.
 */
export async function persistRepairReport(
  blob: Blob,
  repairId: string,
  filename: string,
): Promise<string | null> {
  try {
    // Remove previous repair report(s) for this repairId (storage + DB rows),
    // so only the most recent one remains.
    try {
      const { data: prevReports } = await db
        .from('report')
        .select('storage_path')
        .eq('reference_id', repairId)
        .eq('type', 'repair');

      const pathsToRemove = ((prevReports as { storage_path: string | null }[]) || [])
        .map((r) => r.storage_path)
        .filter((p): p is string => !!p && !p.startsWith('pending/'));

      if (pathsToRemove.length > 0) {
        await supabase.storage.from('reports').remove(pathsToRemove);
      }

      await db.from('report').delete().eq('reference_id', repairId).eq('type', 'repair');
    } catch {
      /* ignore cleanup errors */
    }

    const storagePath = `repair/${repairId}/${filename}`;
    let finalStoragePath: string | null = null;
    const { error: uploadError } = await supabase.storage
      .from('reports')
      .upload(storagePath, blob, { contentType: 'application/pdf', upsert: true });
    if (uploadError) {
      // Best-effort: the DB row is still inserted (with a pending/ path) so the
      // "Download report" button reappears. Log for diagnosis.
      console.error('[repairReport] persist upload failed:', uploadError);
    } else {
      finalStoragePath = storagePath;
    }

    // The `report` INSERT policy enforces `with check (generated_by = auth.uid())`.
    // Resolve the uid straight from the session so the RLS check passes.
    let generatedBy: string | null = null;
    try {
      const { data: authData } = await supabase.auth.getUser();
      generatedBy = authData?.user?.id ?? null;
    } catch (authErr) {
      console.error('[repairReport] getUser failed:', authErr);
    }

    const persistedPath = finalStoragePath || `pending/${repairId}/${filename}`;
    const { error: insertError } = await db.from('report').insert({
      reference_id: repairId,
      type: 'repair',
      generated_by: generatedBy,
      generated_at: new Date().toISOString(),
      filename,
      storage_path: persistedPath,
    });
    if (insertError) {
      console.error('[repairReport] persist insert failed:', insertError);
    }

    // Return the REAL storage path when the upload succeeded, or null when it
    // failed (so the caller can revert the optimistic "download" button).
    return finalStoragePath;
  } catch (err) {
    // Best-effort: persistence must never break the on-the-fly download, but we
    // log the failure instead of swallowing it silently.
    console.error('[repairReport] persist unexpected error:', err);
    return null;
  }
}
