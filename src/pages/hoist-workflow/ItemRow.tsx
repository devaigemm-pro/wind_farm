import { useEffect, useRef, useState } from 'react';
import { Loader2, Plus, Star, Upload, Check, Ruler, Camera } from 'lucide-react';
import { getHoistLabel, HOIST_CERT_BY_CODE } from '@/constants/hoist-certification-steps';
import { byReportOrder } from '@/utils/reportOrder';
import type { HoistPhoto, HoistItemNode } from '@/services/hoistCertification.service';
import { C,   itemCard, itemDropActiveStyle, itemRowHeader, itemTypeChip, itemRowTitle, itemRowCount, emptyItem, columns, col, colDropActive, colTitle, grid, colEmpty, dropPlaceholder, itemAddBtn, itemDropHint, itemDropHintActive } from '../HoistCertificationWorkflow.styles';
import { ITEM_MIME, dragState, isFileDrag, type UploadToItem } from './helpers';
import { CheckBadge, EditableCheck, EditableValue, MeasurementBadge } from './badges';
import { PhotoCard } from './PhotoCard';

export interface ItemRowProps {
  item: HoistItemNode;
  locale: 'es' | 'en';
  t: (key: string) => string;
  readOnly: boolean;
  pendingPhotoIds: Set<string>;
  onSelect: (photo: HoistPhoto, selected: boolean) => void;
  onMovePhoto?: (
    photoId: string,
    originItemCode: string,
    targetItemId: string | null,
    targetItemCode: string,
  ) => void;
  /** Upload image files into THIS item (undefined = read-only client). */
  onUploadPhoto?: UploadToItem;
  /** Persist the dragged order of the selected-for-report photos (undefined = read-only). */
  onReorderSelected?: (orderedIds: string[]) => void;
  onPreview: (photo: HoistPhoto) => void;
  hoverTargetKey: string | null;
  setHoverTargetKey: (key: string | null) => void;
}

/**
 * One typed ITEM. Renders according to item.itemType:
 *   - 'check'        → a cumple/no cumple badge (verde/rojo) or "sin dato".
 *   - 'measurement'  → the measured value (+ unit) badge, then a photo gallery.
 *   - 'photo'        → a photo gallery only.
 * Photo items ('photo' and 'measurement') expose the same two-column drag&drop
 * selection used by CleaningWorkflow (shared hover target, no fragile dragLeave).
 */
export function ItemRow({
  item,
  locale,
  t,
  readOnly,
  pendingPhotoIds,
  onSelect,
  onMovePhoto,
  onUploadPhoto,
  onReorderSelected,
  onPreview,
  hoverTargetKey,
  setHoverTargetKey,
}: ItemRowProps) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropActive, setDropActive] = useState(false);
  // Selected-for-report card currently hovered while reordering by drag.
  const [overId, setOverId] = useState<string | null>(null);
  // File-upload drop highlight (OS file drag over this item) + in-flight state.
  const [fileDropActive, setFileDropActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const thisKey = item.itemId ?? item.itemCode;
  // Only photo-capture items show a gallery. Verification ('check') and
  // measurement items show no photos, even if old photos exist (e.g. items that
  // were 'photo' before becoming 'check'); those photos stay in the DB.
  const isWebEditable = !!HOIST_CERT_BY_CODE[item.itemCode]?.webEditable;
  const hasPhotos = item.itemType === 'photo';
  const itemDropActive = hoverTargetKey != null && hoverTargetKey === thisKey;

  useEffect(() => {
    const clear = () => setDropActive(false);
    document.addEventListener('dragend', clear);
    document.addEventListener('drop', clear);
    return () => {
      document.removeEventListener('dragend', clear);
      document.removeEventListener('drop', clear);
    };
  }, []);

  const photos = item.photos;
  const available = photos.filter((p) => !p.hoistSelected);
  const selected = photos.filter((p) => p.hoistSelected).sort(byReportOrder);

  // A photo-bearing item can RECEIVE a moved photo whenever writable.
  const canReceiveMove = hasPhotos && !readOnly && !!onMovePhoto;

  // A photo-bearing item can RECEIVE an UPLOAD (drop files from disk / "+"
  // button) when writable. Pure 'check' items without photos show no gallery,
  // so they don't take uploads (same rule as receiving a moved photo).
  const canUpload = hasPhotos && !readOnly && !!onUploadPhoto;

  // Run the upload for a batch of files, scoping the spinner to THIS item.
  const runUpload = async (files: File[]) => {
    if (!canUpload || !onUploadPhoto || files.length === 0) return;
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (images.length === 0) return;
    setUploading(true);
    try {
      await onUploadPhoto(images, { itemId: item.itemId, itemCode: item.itemCode });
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

  // Enable the drag handlers when EITHER move or upload is possible.
  const dragEnabled = canReceiveMove || canUpload;

  const isForeignDrag = (e: React.DragEvent) => {
    const origin = dragState.originItemCode ?? e.dataTransfer.getData(ITEM_MIME);
    return origin !== item.itemCode;
  };

  // ── Reorder the selected-for-report photos by dragging (same item) ──────────
  const canReorder = hasPhotos && !readOnly && !!onReorderSelected;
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
  const TypeIcon =
    item.itemType === 'check' ? Check : item.itemType === 'measurement' ? Ruler : Camera;

  return (
    <div
      style={{
        ...itemCard,
        ...(itemDropActive ? itemDropActiveStyle : {}),
        ...(fileDropActive ? itemDropActiveStyle : {}),
      }}
      onDragOver={
        dragEnabled
          ? (e) => {
              // OS file drags (upload) take priority over internal photo moves.
              if (canUpload && isFileDrag(e)) {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
                setFileDropActive(true);
                return;
              }
              if (!canReceiveMove) return;
              if (!isForeignDrag(e)) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              setHoverTargetKey(thisKey);
            }
          : undefined
      }
      // onDragLeave only clears the FILE-upload highlight; the move highlight
      // is never cleared here (same reasoning as RepairWorkflow StageRow).
      onDragLeave={
        canUpload
          ? (e) => {
              const related = e.relatedTarget as Node | null;
              if (!related || !e.currentTarget.contains(related)) setFileDropActive(false);
            }
          : undefined
      }
      onDrop={
        dragEnabled
          ? (e) => {
              // OS file drop → upload into this item.
              if (canUpload && isFileDrag(e)) {
                e.preventDefault();
                setFileDropActive(false);
                const files = e.dataTransfer.files;
                if (files && files.length > 0) void runUpload(Array.from(files));
                return;
              }
              if (!canReceiveMove) return;
              const origin =
                e.dataTransfer.getData(ITEM_MIME) || (dragState.originItemCode ?? '');
              if (origin === item.itemCode) return; // same-item → inner column handles it
              e.preventDefault();
              const id = e.dataTransfer.getData('text/plain') || dragId;
              if (id && onMovePhoto) {
                onMovePhoto(id, origin, item.itemId, item.itemCode);
              }
              setHoverTargetKey(null);
            }
          : undefined
      }
    >
      <div style={itemRowHeader}>
        <span style={itemTypeChip}>
          <TypeIcon size={12} />
          {t(`hoist.type.${item.itemType}`)}
        </span>
        <h3 style={itemRowTitle}>{getHoistLabel(item.itemCode, locale)}</h3>
        {/* State badge for check / measurement */}
        {item.itemType === 'check' &&
          (readOnly ? (
            <CheckBadge passed={item.passed} t={t} />
          ) : (
            <EditableCheck itemCode={item.itemCode} passed={item.passed} t={t} />
          ))}
        {item.itemType === 'measurement' &&
          (isWebEditable && !readOnly ? (
            <EditableValue itemCode={item.itemCode} value={item.measurementValue} t={t} />
          ) : (
            <MeasurementBadge value={item.measurementValue} unit={item.measurementUnit} t={t} />
          ))}
        {hasPhotos && (
          <span style={itemRowCount}>
            {photos.length} {t('hoist.photos')} · {selected.length} {t('hoist.selected')}
          </span>
        )}
        {/* "Add photo" button + hidden input — alternative to drag&drop. */}
        {canUpload && (
          <>
            <button
              type="button"
              style={itemAddBtn}
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              title={t('hoist.addPhoto')}
            >
              {uploading ? (
                <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
              ) : (
                <Plus size={13} />
              )}
              {t('hoist.addPhoto')}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png"
              multiple
              onChange={handleFileInput}
              style={{ display: 'none' }}
              aria-label={t('hoist.addPhoto')}
            />
          </>
        )}
      </div>

      {/* File-drop hint: visible while an OS file drag hovers this item, or a
          subtle persistent dropzone affordance when the item is empty. */}
      {canUpload && (fileDropActive || photos.length === 0) && (
        <div style={{ ...itemDropHint, ...(fileDropActive ? itemDropHintActive : {}) }}>
          <Upload size={15} />
          <span>{uploading ? t('hoist.uploading') : t('hoist.dropToUpload')}</span>
        </div>
      )}

      {/* Photo items: two-column selection grid. Check items: no gallery. */}
      {!hasPhotos ? null : photos.length === 0 ? (
        <p style={emptyItem}>{t('hoist.noPhotosItem')}</p>
      ) : (
        <div style={columns}>
          {/* Left: all photos of the item (drag source) */}
          <div style={col}>
            <div style={colTitle}>{t('hoist.allPhotos')}</div>
            <div style={grid}>
              {available.length === 0 ? (
                <p style={colEmpty}>{t('hoist.allSelectedItem')}</p>
              ) : (
                available.map((photo) => (
                  <PhotoCard
                    key={photo.id}
                    photo={photo}
                    originItemCode={item.itemCode}
                    dimmed={dragId === photo.id}
                    pending={pendingPhotoIds.has(photo.id)}
                    readOnly={readOnly}
                    onDragStart={() => setDragId(photo.id)}
                    onDragEnd={endDrag}
                    action="add"
                    actionLabel={t('hoist.select')}
                    onAction={() => onSelect(photo, true)}
                    onPreview={() => onPreview(photo)}
                  />
                ))
              )}
            </div>
          </div>

          {/* Right: selected photos (drop zone). Handles ONLY same-item selection. */}
          <div
            style={{ ...col, ...(dropActive ? colDropActive : {}) }}
            onDragOver={
              readOnly
                ? undefined
                : (e) => {
                    if (isForeignDrag(e)) return; // foreign → bubble to item move zone
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = 'move';
                    setDropActive(true);
                    if (hoverTargetKey === thisKey) setHoverTargetKey(null);
                  }
            }
            onDragLeave={readOnly ? undefined : () => setDropActive(false)}
            onDrop={
              readOnly
                ? undefined
                : (e) => {
                    if (isForeignDrag(e)) return; // handled by item-level drop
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
              <Star size={13} color={C.brand} /> {t('hoist.selectedForReport')}
            </div>
            <div style={grid}>
              {selected.length === 0 ? (
                <p style={dropPlaceholder}>{t('hoist.dropHere')}</p>
              ) : (
                selected.map((photo) => (
                  <PhotoCard
                    key={photo.id}
                    photo={photo}
                    originItemCode={item.itemCode}
                    dimmed={dragId === photo.id}
                    pending={pendingPhotoIds.has(photo.id)}
                    readOnly={readOnly}
                    onDragStart={() => setDragId(photo.id)}
                    onDragEnd={endDrag}
                    action="remove"
                    actionLabel={t('hoist.remove')}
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

// ─── State badges (check / measurement) ─────────────────────────────────────────
