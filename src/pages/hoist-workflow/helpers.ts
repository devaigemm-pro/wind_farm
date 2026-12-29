import { createContext } from 'react';
import type { HoistConditionValue, HoistPhoto, HoistStepNode, HoistItemNode } from '@/services/hoistCertification.service';

/**
 * Turbine campaign shown by this workflow. Sub-components read it from here
 * (not from the URL) so the workflow also works embedded in the parent
 * campaign page, where the URL holds the parent id.
 */
export const HoistCampaignIdContext = createContext<string | undefined>(undefined);

export function stepItems(step: HoistStepNode): HoistItemNode[] {
  if (step.hasGroups) return [...step.items, ...step.groups.flatMap((g) => g.items)];
  return step.items;
}

/** Photos shown on screen / in the report: only photo-capture items carry them. */
export function shownPhotos(it: HoistItemNode): HoistPhoto[] {
  return it.itemType === 'photo' ? it.photos : [];
}

export function countPhotos(tree: HoistStepNode[]): number {
  let n = 0;
  for (const step of tree) for (const it of stepItems(step)) n += shownPhotos(it).length;
  return n;
}

export function countSelected(tree: HoistStepNode[]): number {
  let n = 0;
  for (const step of tree)
    for (const it of stepItems(step)) n += shownPhotos(it).filter((p) => p.hoistSelected).length;
  return n;
}

export const ITEM_MIME = 'application/x-hoist-item-code';

// Origin item code of the drag currently in flight (see ZONE_MIME in CleaningWorkflow).
export const dragState = { originItemCode: null as string | null };

// ─── Step section (level 1, collapsible) — owns the shared move highlight ───────

export type UploadToItem = (
  files: File[],
  target: { itemId: string | null; itemCode: string },
) => Promise<void>;

// True when the drag in flight carries OS files (a file drag from the laptop),
// as opposed to an internal photo-card drag. Same as RepairWorkflow.isFileDrag.
export function isFileDrag(e: React.DragEvent): boolean {
  const types = e.dataTransfer?.types;
  if (!types) return false;
  return Array.from(types).includes('Files');
}

/** Local YYYY-MM-DD of a timestamp (for <input type="date">); '' when absent. */
export function toIsoDate(ts: string | null | undefined): string {
  if (!ts) return '';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const CONDITION_KEY: Record<HoistConditionValue, string> = {
  certificado: 'hoist.certified',
  certificado_con_observaciones: 'hoist.certifiedWithObs',
  no_certificado: 'hoist.notCertified',
};
