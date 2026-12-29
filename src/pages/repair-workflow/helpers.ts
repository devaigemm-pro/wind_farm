import type { RepairDefectNode, RepairPhoto } from '@/services/repair.service';

export const BLADE_LABELS: Record<number, string> = { 1: 'A', 2: 'B', 3: 'C' };

export const DEFECT_TYPE_LABELS: Record<string, { es: string; en: string }> = {
  le_erosion: { es: 'Erosión LE', en: 'LE erosion' },
  vortex: { es: 'Vortex', en: 'Vortex' },
  paint_defect: { es: 'Daños de pintura', en: 'Paint defect' },
  crack: { es: 'Grieta', en: 'Crack' },
  delamination: { es: 'Delaminación', en: 'Delamination' },
  lightning_damage: { es: 'Daño por rayo', en: 'Lightning damage' },
  other: { es: 'Otros', en: 'Other' },
};

export function formatDefectType(type: string, locale: 'es' | 'en'): string {
  const label = DEFECT_TYPE_LABELS[type];
  if (label) return locale === 'es' ? label.es : label.en;
  return type.replace(/_/g, ' ');
}

export interface BladeGroup {
  position: number;
  label: string;
  /** Blade serial number shared by every defect of the blade (from the first node). */
  serial: string | null;
  nodes: RepairDefectNode[];
}

/**
 * Group defect nodes by blade (A/B/C), ordered by blade position, and within
 * each blade by the per-blade correlative (A1, A2, ...). Defects with an unknown
 * blade (position 0) are grouped last under "—".
 */
export function groupDefectsByBlade(tree: RepairDefectNode[]): BladeGroup[] {
  const byPosition = new Map<number, RepairDefectNode[]>();
  for (const node of tree) {
    const pos = node.defect.bladePosition || 0;
    if (!byPosition.has(pos)) byPosition.set(pos, []);
    byPosition.get(pos)!.push(node);
  }
  const positions = [...byPosition.keys()].sort((a, b) => {
    // Known blades (1,2,3) first in order; unknown (0) last.
    if (a === 0) return 1;
    if (b === 0) return -1;
    return a - b;
  });
  return positions.map((position) => {
    const nodes = byPosition.get(position)!.slice().sort((a, b) =>
      (a.defect.defectNumber ?? '').localeCompare(b.defect.defectNumber ?? '', undefined, {
        numeric: true,
      }),
    );
    // All defects of a blade share the same serial → take it from the first node.
    const serial = nodes[0]?.defect.bladeSerial ?? null;
    return { position, label: BLADE_LABELS[position] ?? '—', serial, nodes };
  });
}

// Custom dataTransfer MIME carrying the ORIGIN stage id of the dragged photo.
// Lets a drop target tell "move to another stage" (origin != this stage) apart
// from "select within the same stage" (origin == this stage). Catalog fallback
// stages have stageId null → serialized as an empty string.
export const STAGE_MIME = 'application/x-stage-id';

// Origin stage id of the drag currently in flight. dataTransfer.getData() is
// NOT readable during `dragover` in most browsers (only on `drop`), so the
// drop zones can't use it to decide, mid-drag, whether to highlight. This
// module-level value is set on dragStart and read synchronously during
// dragover to distinguish a cross-stage move from a same-stage selection. It's
// safe as a singleton because only one HTML5 drag can be in flight at a time.
export const dragState = { originStageId: null as string | null };

// True when the drag in flight carries OS files (a file drag from the laptop),
// as opposed to an internal HTML5 photo-card drag (text/plain + STAGE_MIME).
// Used to tell "upload from disk" apart from "move/select a photo".
export function isFileDrag(e: React.DragEvent): boolean {
  const types = e.dataTransfer?.types;
  if (!types) return false;
  // DataTransfer.types is a DOMStringList/array; 'Files' is present on OS drags.
  return Array.from(types).includes('Files');
}

/** Order of the "selected for report" photos: manual drag order first
 *  (metadata.report_order), then the rest by captureOrder. Same rule the PDF uses. */
export function byReportOrder(a: RepairPhoto, b: RepairPhoto): number {
  const ao = a.reportOrder;
  const bo = b.reportOrder;
  if (ao != null && bo != null && ao !== bo) return ao - bo;
  if (ao != null && bo == null) return -1;
  if (ao == null && bo != null) return 1;
  return a.captureOrder - b.captureOrder;
}
