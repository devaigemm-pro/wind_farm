import { Loader2, Star, X } from 'lucide-react';
import { useLanguage } from '@/components/design-system';
import type { HoistPhoto } from '@/services/hoistCertification.service';
import { C,  photoCardWrap, photoCard, photoUploader, photoImg, photoBroken, photoActionBtn, photoPendingOverlay } from '../HoistCertificationWorkflow.styles';
import { ITEM_MIME, dragState } from './helpers';

export interface PhotoCardProps {
  photo: HoistPhoto;
  originItemCode: string;
  dimmed: boolean;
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
  originItemCode,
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
  const uploaderLabel = `${t('hoist.uploadedByShort')}: ${photo.uploadedBy ?? '—'}`;
  const interactive = !readOnly && !pending;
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
                e.dataTransfer.setData(ITEM_MIME, originItemCode);
                dragState.originItemCode = originItemCode;
                e.dataTransfer.effectAllowed = 'move';
                onDragStart();
              }
            : undefined
        }
        onDragEnd={
          interactive
            ? () => {
                dragState.originItemCode = null;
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
