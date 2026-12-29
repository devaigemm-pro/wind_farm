import { isSanPedroV2, repairStageDisplayNumber } from '@/constants/repair-stages';
import { useEffect, useRef, useState } from 'react';
import { Loader2, Lock, Plus, Star, Upload } from 'lucide-react';
import type { RepairPhoto, RepairStageNode } from '@/services/repair.service';
import { C,   stageCard, stageDropActiveStyle, stageHeader, stageAddBtn, stageDropHint, stageDropHintActive, stageOrder, lockedChip, stageTitle, stageCount, emptyStage, stageNote, stageNoteLabel, columns, col, colDropActive, colTitle, grid, colEmpty, dropPlaceholder } from '../RepairWorkflow.styles';
import { STAGE_MIME, byReportOrder, dragState, isFileDrag } from './helpers';
import { PhotoCard } from './PhotoCard';

export interface StageRowProps {
  defectId: string;
  /** The defect's repair_id (null when no repair row exists yet). Required to
      upload a photo; uploads are disabled when null. */
  repairId: string | null;
  stage: RepairStageNode;
  /** All stages of the defect — used to resolve a photo dragged in from
      another stage (it isn't in this stage's own photos list). */
  defectStages: RepairStageNode[];
  t: (key: string) => string;
  readOnly: boolean;
  pendingPhotoIds: Set<string>;
  onSelect: (photo: RepairPhoto, selected: boolean) => void;
  /** Move a photo to another stage of the same defect (undefined = read-only client). */
  onMovePhoto?: (photo: RepairPhoto, targetStageId: string, targetStageCode: string) => void;
  /** Upload image files into THIS stage (undefined = read-only client). */
  onUploadPhoto?: (
    files: File[],
    target: { repairId: string; repairStageId: string; stageCode: string },
  ) => Promise<void>;
  /** Persist the dragged order of the selected-for-report photos (undefined = read-only). */
  onReorderSelected?: (orderedIds: string[]) => void;
  onPreview: (photo: RepairPhoto) => void;
  /** Stage id currently hovered as a cross-stage move target (shared by all
      StageRows of the defect). This row is highlighted when it equals its own
      stageId. */
  hoverTargetStageId: string | null;
  /** Setter for the shared hover target. Called with this stage's id on
      foreign dragOver, and with null on drop/leave to clear the highlight. */
  setHoverTargetStageId: (id: string | null) => void;
}

export function StageRow({
  defectId,
  repairId,
  stage,
  defectStages,
  t,
  readOnly,
  pendingPhotoIds,
  onSelect,
  onMovePhoto,
  onUploadPhoto,
  onReorderSelected,
  onPreview,
  hoverTargetStageId,
  setHoverTargetStageId,
}: StageRowProps) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropActive, setDropActive] = useState(false);
  // Selected-for-report card currently hovered while reordering by drag.
  const [overId, setOverId] = useState<string | null>(null);
  // File-upload drop highlight (OS file drag over this stage) + in-flight state.
  const [fileDropActive, setFileDropActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // This stage's own id (empty string for catalog fallback stages with no id).
  const thisStageId = stage.stageId ?? '';
  // Cross-stage move highlight is derived from the SHARED hover target, not a
  // local boolean — so a single reset upstream clears every stage at once (see
  // StagesList). No per-row dragend listener is needed for the stage highlight.
  const stageDropActive = hoverTargetStageId != null && hoverTargetStageId === thisStageId;

  // Safety net for the same-stage selection-column highlight (`dropActive`).
  // Its drop/leave handlers normally clear it, but a cancelled drag may skip
  // the leave; a single dragend reset guarantees it never sticks. (The
  // cross-stage move highlight is handled upstream by StagesList's shared
  // state, so it is NOT touched here.)
  useEffect(() => {
    const clear = () => setDropActive(false);
    document.addEventListener('dragend', clear);
    document.addEventListener('drop', clear);
    return () => {
      document.removeEventListener('dragend', clear);
      document.removeEventListener('drop', clear);
    };
  }, []);

  const photos = stage.photos;
  const available = photos.filter((p) => !p.repairSelected);
  const selected = photos.filter((p) => p.repairSelected).sort(byReportOrder);
  // Scope drop zone to this defect+stage to avoid cross-stage drops.
  const dropKey = `${defectId}::${stage.stageCode}`;

  // This stage can RECEIVE a moved photo only when writable and it's a real
  // stage (has a repair_stage_id — catalog fallback stages have stageId null).
  // Optional stage NOT unlocked by the technician in the app: shown, but
  // locked on the web (no uploads, no photos moved in, no reorder).
  const locked = stage.optional && !stage.enabled;
  const canReceiveMove = !readOnly && !locked && !!onMovePhoto && stage.stageId != null;

  // This stage can RECEIVE an UPLOAD (drop files from disk / "+" button) only
  // when writable, it's a real stage (has a repair_stage_id), and the defect
  // has a repair row (repairId) to attach the photo to. Catalog fallback stages
  // (no repair_stage_id) can't be uploaded to.
  const canUpload =
    !readOnly && !locked && !!onUploadPhoto && stage.stageId != null && repairId != null;

  // Run the upload for a batch of files, scoping the spinner to THIS stage.
  const runUpload = async (files: File[]) => {
    if (!canUpload || !onUploadPhoto || !repairId || !stage.stageId || files.length === 0) return;
    // Only keep image files; the service also re-validates each one.
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (images.length === 0) return;
    setUploading(true);
    try {
      await onUploadPhoto(images, {
        repairId,
        repairStageId: stage.stageId,
        stageCode: stage.stageCode,
      });
    } finally {
      setUploading(false);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) void runUpload(Array.from(files));
    // Reset so the same file can be re-selected.
    e.target.value = '';
  };

  // True when the in-flight drag started in a DIFFERENT stage than this one.
  // Reads the module-level origin tracker (dataTransfer.getData is unreadable
  // during dragover). On a real `drop` the dataTransfer value is authoritative
  // and used as a fallback when the tracker was already cleared.
  const isForeignDrag = (e: React.DragEvent) => {
    const origin = dragState.originStageId ?? e.dataTransfer.getData(STAGE_MIME);
    return origin !== (stage.stageId ?? '');
  };

  // Combined dragOver for the stage card: OS file drags (upload) take priority
  // and are kept separate from internal cross-stage photo moves.
  const handleStageDragOver = (e: React.DragEvent) => {
    if (canUpload && isFileDrag(e)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      setFileDropActive(true);
      return;
    }
    if (!canReceiveMove) return;
    // Only react to cross-stage moves here; same-stage selection is handled by
    // the "selected" column drop zone below.
    if (!isForeignDrag(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    // Point the SHARED hover target at this stage. Setting the same value
    // repeatedly (dragOver fires continuously) is a no-op for React, and
    // switching stages reassigns it so only one stage is ever highlighted.
    setHoverTargetStageId(thisStageId);
  };

  const handleStageDrop = (e: React.DragEvent) => {
    // OS file drop → upload into this stage.
    if (canUpload && isFileDrag(e)) {
      e.preventDefault();
      setFileDropActive(false);
      const files = e.dataTransfer.files;
      if (files && files.length > 0) void runUpload(Array.from(files));
      return;
    }
    if (!canReceiveMove) return;
    const origin = e.dataTransfer.getData(STAGE_MIME) || (dragState.originStageId ?? '');
    // Same-stage drop → let the inner "selected" column handle it.
    if (origin === thisStageId) return;
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain');
    const photo = photos.find((p) => p.id === id);
    // The dragged photo belongs to another stage, so it won't be in this
    // stage's photos; find it from the full defect tree instead.
    const moved = photo ?? defectStages.flatMap((s) => s.photos).find((p) => p.id === id);
    if (moved && onMovePhoto) {
      onMovePhoto(moved, stage.stageId!, stage.stageCode);
    }
    // Reset the shared highlight LAST and unconditionally (single shared value,
    // see StagesList). The global dragend in StagesList is the backstop.
    setHoverTargetStageId(null);
  };

  // ── Reorder the selected-for-report photos by dragging (same stage) ─────────
  const canReorder = !readOnly && !locked && !!onReorderSelected;
  const isReorderDrag = (e: React.DragEvent) =>
    canReorder && !!dragId && selected.some((p) => p.id === dragId) && !isForeignDrag(e);
  const endDrag = () => {
    setDragId(null);
    setOverId(null);
  };
  const handleCardDragOver = (e: React.DragEvent, targetId: string) => {
    // Not a reorder (e.g. a photo from the left column) → bubble to the column.
    if (!isReorderDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (overId !== targetId) setOverId(targetId);
  };
  const handleCardDrop = (e: React.DragEvent, targetId: string) => {
    if (!isReorderDrag(e) || !dragId || !onReorderSelected) return;
    e.preventDefault();
    e.stopPropagation();
    const ids = selected.map((p) => p.id);
    const from = ids.indexOf(dragId);
    const to = ids.indexOf(targetId);
    endDrag();
    if (from < 0 || to < 0 || from === to) return;
    // The dragged photo takes the position of the one it was dropped on.
    ids.splice(to, 0, ids.splice(from, 1)[0]!);
    onReorderSelected(ids);
  };

  // Enable the drag handlers when EITHER move or upload is possible.
  const dragEnabled = canReceiveMove || canUpload;

  return (
    <div
      style={{
        ...stageCard,
        ...(stageDropActive ? stageDropActiveStyle : {}),
        ...(fileDropActive ? stageDropActiveStyle : {}),
      }}
      onDragOver={dragEnabled ? handleStageDragOver : undefined}
      // onDragLeave only clears the FILE-upload highlight (the move highlight is
      // managed by StagesList's shared state + global dragend). Guard against the
      // dragleave that fires when crossing into a child element by checking the
      // pointer actually left the card bounds.
      onDragLeave={
        canUpload
          ? (e) => {
              const related = e.relatedTarget as Node | null;
              if (!related || !e.currentTarget.contains(related)) setFileDropActive(false);
            }
          : undefined
      }
      onDrop={dragEnabled ? handleStageDrop : undefined}
    >
      <div style={stageHeader}>
        <span style={stageOrder}>
          {repairStageDisplayNumber(
            stage.stageCode,
            stage.sortOrder,
            defectStages.some((s) => s.stageCode === 'sp4'),
            isSanPedroV2(defectStages.map((s) => s.stageCode)),
          )}
        </span>
        <h3 style={locked ? { ...stageTitle, color: '#9CA3AF' } : stageTitle}>{stage.stageLabel}</h3>
        {locked && (
          <span style={lockedChip} title={t('repair.stageLockedHint')}>
            <Lock size={12} /> {t('repair.stageLocked')}
          </span>
        )}
        <span style={stageCount}>
          {photos.length} {t('repair.photos')} · {selected.length} {t('repair.selected')}
        </span>
        {/* "Add photo" button + hidden input — alternative to drag&drop. Only
            when this stage can receive uploads (writable, real stage, repair
            exists). Shows a spinner while an upload is in flight. */}
        {canUpload && (
          <>
            <button
              type="button"
              style={stageAddBtn}
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              title={t('repair.addPhoto')}
            >
              {uploading ? (
                <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
              ) : (
                <Plus size={13} />
              )}
              {t('repair.addPhoto')}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png"
              multiple
              onChange={handleFileInput}
              style={{ display: 'none' }}
              aria-label={t('repair.addPhoto')}
            />
          </>
        )}
      </div>

      {/* File-drop hint: visible while an OS file drag hovers this stage, or a
          subtle persistent dropzone affordance when the stage is empty. */}
      {canUpload && (fileDropActive || photos.length === 0) && (
        <div style={{ ...stageDropHint, ...(fileDropActive ? stageDropHintActive : {}) }}>
          <Upload size={15} />
          <span>{uploading ? t('repair.uploading') : t('repair.dropToUpload')}</span>
        </div>
      )}

      {stage.note ? (
        <p style={stageNote}>
          <span style={stageNoteLabel}>{t('repair.stageNote')}:</span> {stage.note}
        </p>
      ) : null}

      {photos.length === 0 ? (
        <p style={emptyStage}>{t('repair.noPhotosStage')}</p>
      ) : (
        <div style={columns}>
          {/* Left: all photos of the defect+stage (drag source) */}
          <div style={col}>
            <div style={colTitle}>{t('repair.allPhotos')}</div>
            <div style={grid}>
              {available.length === 0 ? (
                <p style={colEmpty}>{t('repair.allSelectedStage')}</p>
              ) : (
                available.map((photo) => (
                  <PhotoCard
                    key={photo.id}
                    photo={photo}
                    originStageId={stage.stageId}
                    dimmed={dragId === photo.id}
                    pending={pendingPhotoIds.has(photo.id)}
                    readOnly={readOnly}
                    onDragStart={() => setDragId(photo.id)}
                    onDragEnd={endDrag}
                    action="add"
                    actionLabel={t('repair.select')}
                    onAction={() => onSelect(photo, true)}
                    onPreview={() => onPreview(photo)}
                  />
                ))
              )}
            </div>
          </div>

          {/* Right: selected photos (drop zone). Handles ONLY same-stage
              selection (toggle selected_for_report). A photo dragged from
              ANOTHER stage is ignored here and handled by the stage-level drop
              zone (move to stage); its onDragOver/onDrop don't preventDefault
              so the event bubbles up to the stage card. */}
          <div
            style={{ ...col, ...(dropActive ? colDropActive : {}) }}
            data-drop={dropKey}
            onDragOver={
              readOnly
                ? undefined
                : (e) => {
                    // Foreign drag → let it bubble to the stage-level move zone.
                    if (isForeignDrag(e)) return;
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = 'move';
                    setDropActive(true);
                    // A same-stage selection drag is NOT a cross-stage move, so
                    // make sure this stage isn't also highlighted as a move
                    // target (clears the shared hover if it points here).
                    if (hoverTargetStageId === thisStageId) setHoverTargetStageId(null);
                  }
            }
            onDragLeave={readOnly ? undefined : () => setDropActive(false)}
            onDrop={
              readOnly
                ? undefined
                : (e) => {
                    if (isForeignDrag(e)) return; // handled by stage-level drop
                    e.preventDefault();
                    e.stopPropagation();
                    setDropActive(false);
                    const id = e.dataTransfer.getData('text/plain') || dragId;
                    const photo = photos.find((p) => p.id === id);
                    if (photo) onSelect(photo, true);
                    setDragId(null);
                  }
            }
          >
            <div style={colTitle}>
              <Star size={13} color={C.brand} /> {t('repair.selectedForReport')}
            </div>
            <div style={grid}>
              {selected.length === 0 ? (
                <p style={dropPlaceholder}>{t('repair.dropHere')}</p>
              ) : (
                selected.map((photo) => (
                  <PhotoCard
                    key={photo.id}
                    photo={photo}
                    originStageId={stage.stageId}
                    dimmed={dragId === photo.id}
                    pending={pendingPhotoIds.has(photo.id)}
                    readOnly={readOnly}
                    onDragStart={() => setDragId(photo.id)}
                    onDragEnd={endDrag}
                    action="remove"
                    actionLabel={t('repair.remove')}
                    onAction={() => onSelect(photo, false)}
                    onPreview={() => onPreview(photo)}
                    selected
                    dropOver={overId === photo.id && dragId !== photo.id}
                    onCardDragOver={canReorder ? (e) => handleCardDragOver(e, photo.id) : undefined}
                    onCardDrop={canReorder ? (e) => handleCardDrop(e, photo.id) : undefined}
                  />
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Photo card ───────────────────────────────────────────────────────────────
