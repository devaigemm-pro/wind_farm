import { Loader2, Star, X } from 'lucide-react';
import { useLanguage } from '@/components/design-system';
import type { RepairPhoto } from '@/services/repair.service';
import { C,  photoCardWrap, photoCard, photoUploader, photoImg, photoBroken, photoActionBtn, photoPendingOverlay } from '../RepairWorkflow.styles';
import { STAGE_MIME, dragState } from './helpers';

export interface PhotoCardProps {
  photo: RepairPhoto;
  /** Origin stage id of this photo (null for catalog fallback stages). Written
      to the drag payload so a drop target can tell move-across-stage apart from
      select-within-stage. */
  originStageId: string | null;
  dimmed: boolean;
  /** True while this photo's selection mutation is in flight → shows a spinner. */
  pending?: boolean;
  selected?: boolean;
  readOnly?: boolean;
  action: 'add' | 'remove';
  actionLabel: string;
  onDragStart: () => void;
  onDragEnd: () => void;
  onAction: () => void;
  onPreview: () => void;
  /** Highlight as the reorder drop target (selected-for-report column). */
  dropOver?: boolean;
  onCardDragOver?: (e: React.DragEvent) => void;
  onCardDrop?: (e: React.DragEvent) => void;
}

export function PhotoCard({
  photo,
  originStageId,
  dimmed,
  pending,
  selected,
  readOnly,
  action,
  actionLabel,
  onDragStart,
  onDragEnd,
  onAction,
  onPreview,
  dropOver,
  onCardDragOver,
  onCardDrop,
}: PhotoCardProps) {
  const { t } = useLanguage();
  // While pending, block drag + action to avoid a double-fire on the same photo.
  const interactive = !readOnly && !pending;
  const uploaderName = photo.uploadedBy ?? '—';
  // Short prefix (CP/CB) so the label fits under the thumbnail without truncating.
  const uploaderLabel = `${t('repair.uploadedByShort')}: ${uploaderName}`;
  return (
    <div
      style={{
        ...photoCardWrap,
        ...(dropOver ? { outline: `2px dashed ${C.brand}`, outlineOffset: 2, borderRadius: 8 } : {}),
      }}
      onDragOver={onCardDragOver}
      onDrop={onCardDrop}
    >
    <div
      draggable={interactive}
      onDragStart={
        interactive
          ? (e) => {
              e.dataTransfer.setData('text/plain', photo.id);
              // Origin stage id → lets drop targets distinguish a cross-stage
              // move from a same-stage selection. Mirrored into the module-level
              // tracker because getData() is unreadable during dragover.
              e.dataTransfer.setData(STAGE_MIME, originStageId ?? '');
              dragState.originStageId = originStageId ?? '';
              e.dataTransfer.effectAllowed = 'move';
              onDragStart();
            }
          : undefined
      }
      onDragEnd={
        interactive
          ? () => {
              dragState.originStageId = null;
              onDragEnd();
            }
          : undefined
      }
      onClick={onPreview}
      onDoubleClick={interactive ? onAction : undefined}
      style={{
        ...photoCard,
        opacity: dimmed ? 0.5 : 1,
        borderColor: selected ? C.brand : C.border,
        cursor: readOnly ? 'zoom-in' : pending ? 'progress' : 'grab',
      }}
      title={photo.filename}
    >
      {photo.thumbnailUrl ? (
        <img
          src={photo.thumbnailUrl}
          alt={photo.filename}
          style={{ ...photoImg, WebkitUserDrag: 'none', userSelect: 'none' } as React.CSSProperties}
          loading="lazy"
          draggable={false}
        />
      ) : (
        <div style={photoBroken}>—</div>
      )}
      {/* Selection control (star/remove) is hidden for read-only (client). */}
      {!readOnly && (
        <button
          style={{
            ...photoActionBtn,
            background: action === 'remove' ? '#EF4444' : C.brand,
            opacity: pending ? 0.5 : 1,
            cursor: pending ? 'progress' : 'pointer',
          }}
          disabled={pending}
          onClick={(e) => {
            e.stopPropagation();
            if (pending) return;
            onAction();
          }}
          aria-label={actionLabel}
          title={actionLabel}
        >
          {action === 'remove' ? <X size={13} /> : <Star size={13} />}
        </button>
      )}
      {/* Processing overlay: shown while the photo's selection is being saved. */}
      {pending && (
        <div style={photoPendingOverlay}>
          <Loader2 size={22} color={C.brand} style={{ animation: 'spin 1s linear infinite' }} />
        </div>
      )}
    </div>
      {/* Uploader label: who uploaded this photo (sits below the image). */}
      <span style={photoUploader} title={uploaderLabel}>{uploaderLabel}</span>
    </div>
  );
}
