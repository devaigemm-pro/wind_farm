import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { getHoistLabel } from '@/constants/hoist-certification-steps';
import type { HoistPhoto, HoistStepNode, HoistGroupNode, HoistItemNode } from '@/services/hoistCertification.service';
import { stepGroup, stepGroupHeader, stepGroupTitle, stepGroupCount, stepGroupBody, subGroupBlock, subGroupTitle, subGroupItems } from '../HoistCertificationWorkflow.styles';
import { shownPhotos, stepItems, type UploadToItem } from './helpers';
import { ItemRow } from './ItemRow';

export interface StepSectionProps {
  step: HoistStepNode;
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
  /** Upload image files into a specific item (undefined = read-only client). */
  onUploadPhoto?: UploadToItem;
  /** Persist the dragged order of the selected-for-report photos (undefined = read-only). */
  onReorderSelected?: (orderedIds: string[]) => void;
  onPreview: (photo: HoistPhoto) => void;
}

/**
 * A collapsible STEP (paso). Renders its items directly, or under sub-groups.
 * Owns the cross-item move highlight as a SINGLE shared state (`hoverTargetKey`)
 * — exactly like ZoneSection in CleaningWorkflow — so a single reset clears
 * every item at once. There is NO fragile onDragLeave on the item-move target:
 * every dragOver REASSIGNS the shared target to the item under the pointer, and
 * the reset happens on drop/dragend (one document-level listener mounted once
 * here). Guarantees exactly one highlighted item at a time with no residue.
 */
export function StepSection({
  step,
  locale,
  t,
  readOnly,
  pendingPhotoIds,
  onSelect,
  onMovePhoto,
  onUploadPhoto,
  onReorderSelected,
  onPreview,
}: StepSectionProps) {
  const [open, setOpen] = useState(false);
  const [hoverTargetKey, setHoverTargetKey] = useState<string | null>(null);

  useEffect(() => {
    const clear = () => setHoverTargetKey(null);
    document.addEventListener('dragend', clear);
    document.addEventListener('drop', clear);
    return () => {
      document.removeEventListener('dragend', clear);
      document.removeEventListener('drop', clear);
    };
  }, []);

  const label = getHoistLabel(step.stepCode, locale);
  const items = stepItems(step);
  const stepPhotoCount = items.reduce((acc, it) => acc + shownPhotos(it).length, 0);

  const renderItem = (item: HoistItemNode) => (
    <ItemRow
      key={item.itemId ?? item.itemCode}
      item={item}
      locale={locale}
      t={t}
      readOnly={readOnly}
      pendingPhotoIds={pendingPhotoIds}
      onSelect={onSelect}
      onMovePhoto={onMovePhoto}
      onUploadPhoto={onUploadPhoto}
      onReorderSelected={onReorderSelected}
      onPreview={onPreview}
      hoverTargetKey={hoverTargetKey}
      setHoverTargetKey={setHoverTargetKey}
    />
  );

  return (
    <div style={stepGroup}>
      <button style={stepGroupHeader} onClick={() => setOpen((o) => !o)}>
        {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
        <span style={stepGroupTitle}>{label}</span>
        <span style={stepGroupCount}>
          {items.length} {t('hoist.items')} · {stepPhotoCount} {t('hoist.photos')}
        </span>
      </button>

      {open && (
        <div style={stepGroupBody}>
          {step.hasGroups ? (
            <>
              {/* Items hanging directly from the step go first, before the sub-groups. */}
              {step.items.length > 0 && (
                <div style={subGroupItems}>{step.items.map(renderItem)}</div>
              )}
              {step.groups.map((group: HoistGroupNode) => (
                <div key={group.groupCode} style={subGroupBlock}>
                  <div style={subGroupTitle}>{getHoistLabel(group.groupCode, locale)}</div>
                  <div style={subGroupItems}>{group.items.map(renderItem)}</div>
                </div>
              ))}
            </>
          ) : (
            <div style={subGroupItems}>{items.map(renderItem)}</div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Item row (typed leaf) ──────────────────────────────────────────────────────
