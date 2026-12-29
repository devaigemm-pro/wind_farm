import { type RGB, type RepairPhotoForPdf } from './types';

export const COLOR_PRIMARY = '#5A8F5A';

export const COLOR_COVER_BG = '#5A8F5A';

export const COLOR_HEADER_TABLE: RGB = [90, 143, 90];

export const NA = 'N/A';

// Block (per-photo) palette — replicates the client's HG Windtec report image.
export const COLOR_BLOCK_LABEL_BG: RGB = [225, 238, 225]; // verde tenue claro (etiquetas)

export const COLOR_BLOCK_VALUE_BG: RGB = [255, 255, 255]; // blanco (valores)

export const COLOR_BLOCK_ORANGE: RGB = [255, 140, 0]; // naranja (categoría del daño)

export const COLOR_BLOCK_LABEL_TEXT: RGB = [0, 0, 0]; // negro bold (etiquetas)

/**
 * Colors by damage category (1-5), matching the "Categorización de Daños"
 * table (renderDamageCategorizationPage) exactly: teal 1-2, amber 3,
 * orange 4, red 5. Shared so every place that shows a category color
 * (the categorization table AND the per-photo "Categoría del daño" cell)
 * stays visually consistent.
 */
export const CATEGORY_COLORS: Record<number, RGB> = {
  1: [0, 139, 148], // teal/cyan
  2: [0, 139, 148], // teal/cyan
  3: [255, 179, 0], // amber/gold
  4: [255, 140, 0], // orange
  5: [255, 0, 0], // red
};

/** Color for a damage category cell; falls back to the orange block color
 *  when the category is out of range or absent (keeps prior visual behavior
 *  for N/A cases). */
export function categoryColor(category: number | null | undefined): RGB {
  if (category != null && CATEGORY_COLORS[category]) return CATEGORY_COLORS[category]!;
  return COLOR_BLOCK_ORANGE;
}

export const PAGE_WIDTH = 210;

export const PAGE_HEIGHT = 297;

export const MARGIN = 14;

export const BLADE_LABELS: Record<number, string> = { 1: 'A', 2: 'B', 3: 'C' };

// Human-readable defect type labels (mirrors reportPdf.service.ts DEFECT_TYPE_LABELS).
export const DEFECT_TYPE_LABELS: Record<string, string> = {
  le_erosion: 'Erosión LE',
  vortex: 'Vortex (paneles faltantes)',
  paint_defect: 'Daños de pintura',
  crack: 'Grieta',
  delamination: 'Delaminación',
  lightning_damage: 'Daño por rayo',
  other: 'Otros',
};

export function formatDefectType(type: string): string {
  return DEFECT_TYPE_LABELS[type] || type.toUpperCase().replace(/_/g, ' ');
}

/**
 * Compose the defect display name exactly like the technician app (doc §6):
 *   type + " " + defect_number + "-" + defect_identifier
 * The type is separated by a space; number and identifier are joined with a
 * dash; empty parts are omitted (e.g. "Grieta A27-XYZ" or "Grieta A27").
 */
export function composeDefectName(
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

export function hexToRgb(hex: string): RGB {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

export function formatDateES(dateStr: string | null | undefined): string {
  if (!dateStr) return NA;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return NA;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${d.getFullYear()}`;
}

export const MONTHS_ABBR = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

/**
 * es-CL short date (DD-MM-YYYY) for the cover subtitle — same format as the
 * inspection cover (toLocaleDateString('es-CL')). NA if empty/invalid.
 */
export function formatDateShortCL(dateStr: string | null | undefined): string {
  if (!dateStr) return NA;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return NA;
  return d.toLocaleDateString('es-CL');
}

/** DD-Mon-YYYY (e.g. "05-Mar-2024") for the block "Fecha" field. Empty if no date. */
export function formatDateBlock(dateStr: string | null | undefined): string {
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
export function sideMarks(side: string | null | undefined): {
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
export function deriveStageDates(photos: RepairPhotoForPdf[]): {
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
