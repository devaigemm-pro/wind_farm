import { useEffect, useState } from 'react';
import type { RepairDefectNode, RepairPhoto } from '@/services/repair.service';
import { stagesWrap } from '../RepairWorkflow.styles';
import { StageRow } from './StageRow';

export interface StagesListProps {
  node: RepairDefectNode;
  t: (key: string) => string;
  readOnly: boolean;
  pendingPhotoIds: Set<string>;
  onSelect: (photo: RepairPhoto, selected: boolean) => void;
  onMovePhoto?: (photo: RepairPhoto, targetStageId: string, targetStageCode: string) => void;
  onUploadPhoto?: (
    files: File[],
    target: { repairId: string; repairStageId: string; stageCode: string },
  ) => Promise<void>;
  /** Persist the dragged order of the selected-for-report photos (undefined = read-only). */
  onReorderSelected?: (orderedIds: string[]) => void;
  onPreview: (photo: RepairPhoto) => void;
}

/**
 * Renders a defect's stages and owns the cross-stage move highlight as a SINGLE
 * shared state (`hoverTargetStageId`) instead of one `stageDropActive` boolean
 * per StageRow.
 *
 * Why this fixes the stuck green border on the DESTINATION stage: with per-row
 * local state, dropping on the target stage created a race — the last
 * `onDragOver` set that row's `stageDropActive=true`, then `onDrop` fired the
 * optimistic update that re-renders/remounts the target row's photos, and the
 * global `dragend` tried to set `false`. Because each row owned its own state
 * and the target re-rendered mid-flight, the `false` wasn't guaranteed to win,
 * so the border stuck. With ONE shared value, a single `setHoverTargetStageId(null)`
 * clears every stage at once — there are no competing per-row states left to
 * leave stale, so the whole class of bug is gone.
 *
 * Reset is unconditional on both the drop (inside each StageRow, after calling
 * onMovePhoto) and on a document-level `dragend` listener mounted ONCE here.
 */
export function StagesList({
  node,
  t,
  readOnly,
  pendingPhotoIds,
  onSelect,
  onMovePhoto,
  onUploadPhoto,
  onReorderSelected,
  onPreview,
}: StagesListProps) {
  // Which stage is currently hovered as the target of a cross-stage move
  // (null = none). Shared by every StageRow of this defect.
  const [hoverTargetStageId, setHoverTargetStageId] = useState<string | null>(null);

  // Single global drag-end safety net for the WHOLE defect: whenever any HTML5
  // drag finishes (drop OR cancel), clear the shared highlight. Mounted once —
  // not once per StageRow — so there's exactly one reset and no race between
  // multiple listeners/states. `drop` is covered too because some browsers skip
  // `dragend` on a source whose DOM node was removed by the optimistic re-render.
  useEffect(() => {
    const clear = () => setHoverTargetStageId(null);
    document.addEventListener('dragend', clear);
    document.addEventListener('drop', clear);
    return () => {
      document.removeEventListener('dragend', clear);
      document.removeEventListener('drop', clear);
    };
  }, []);

  return (
    <div style={stagesWrap}>
      {node.stages.map((stage) => (
        <StageRow
          key={stage.stageId ?? stage.stageCode}
          defectId={node.defect.id}
          repairId={node.repairId}
          stage={stage}
          defectStages={node.stages}
          t={t}
          readOnly={readOnly}
          pendingPhotoIds={pendingPhotoIds}
          onSelect={onSelect}
          onMovePhoto={onMovePhoto}
          onUploadPhoto={onUploadPhoto}
          onReorderSelected={onReorderSelected}
          onPreview={onPreview}
          hoverTargetStageId={hoverTargetStageId}
          setHoverTargetStageId={setHoverTargetStageId}
        />
      ))}
    </div>
  );
}

// ─── Stage row (level 2, with drag&drop) ────────────────────────────────────────
