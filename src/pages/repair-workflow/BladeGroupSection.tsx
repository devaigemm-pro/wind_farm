import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { RepairDefectNode, RepairPhoto, Technician } from '@/services/repair.service';
import {   bladeGroup, bladeGroupHeader, bladeGroupTitle, bladeGroupCount, bladeGroupBody } from '../RepairWorkflow.styles';
import { type BladeGroup } from './helpers';
import { DefectSection } from './DefectSection';

export interface BladeGroupSectionProps {
  group: BladeGroup;
  locale: 'es' | 'en';
  t: (key: string) => string;
  readOnly: boolean;
  pendingPhotoIds: Set<string>;
  onSelect: (photo: RepairPhoto, selected: boolean) => void;
  /** Move a photo to another stage of the same defect (undefined = read-only client). */
  onMovePhoto?: (photo: RepairPhoto, targetStageId: string, targetStageCode: string) => void;
  /** Upload image files into a specific stage (undefined = read-only client). */
  onUploadPhoto?: (
    files: File[],
    target: { repairId: string; repairStageId: string; stageCode: string },
  ) => Promise<void>;
  /** Persist the dragged order of the selected-for-report photos (undefined = read-only). */
  onReorderSelected?: (orderedIds: string[]) => void;
  onPreview: (photo: RepairPhoto) => void;
  onGenerateReport: (repairId: string) => void;
  onDownloadReport: (repairId: string) => void;
  repairsWithReport: Set<string>;
  onDelete?: (node: RepairDefectNode) => void;
  /** Reopen a finished defect (undefined = read-only client). */
  onReopenDefect?: (repairId: string) => Promise<void>;
  /** Lock a defect = mark it finished (undefined = read-only client). */
  onCompleteDefect?: (repairId: string) => Promise<void>;
  /** Report a defect as not repaired = red lock (undefined = read-only client). */
  onNotRepairedDefect?: (repairId: string) => Promise<void>;
  downloadingDefectId: string | null;
  /** Persist the three editable defect fields (undefined = read-only client). */
  onSaveDefectFields?: (
    defectId: string,
    fields: { type: string; defectNumber: string; defectIdentifier: string },
  ) => Promise<void>;
  /** Persist ONLY the defect's severity = "Start category" (undefined = read-only client). */
  onSaveDefectSeverity?: (defectId: string, severity: number | null) => Promise<void>;
  /** Full list of annotation type names offered by the inline type <select>. */
  typeOptions: string[];
  /** Technicians (role='technician') for the "Técnico a cargo" combobox. */
  technicians: Technician[];
  /** Persist a repair progress field (undefined = read-only client). */
  onSaveProgress?: (
    repairId: string,
    fields: {
      startCategory?: number | null;
      finalCategory?: number | null;
      assignedTechnicianId?: string | null;
      progressPercent?: number | null;
    },
  ) => Promise<void>;
}

/**
 * A collapsible group of defects for a single blade. Blades start COLLAPSED on
 * page load (only the blade header is visible); selecting a blade header expands
 * it and reveals its defects, each with its full composed identifier.
 */
export function BladeGroupSection({
  group,
  locale,
  t,
  readOnly,
  pendingPhotoIds,
  onSelect,
  onMovePhoto,
  onUploadPhoto,
  onReorderSelected,
  onPreview,
  onGenerateReport,
  onDownloadReport,
  repairsWithReport,
  onDelete,
  onReopenDefect,
  onCompleteDefect,
  onNotRepairedDefect,
  downloadingDefectId,
  onSaveDefectFields,
  onSaveDefectSeverity,
  typeOptions,
  technicians,
  onSaveProgress,
}: BladeGroupSectionProps) {
  const [open, setOpen] = useState(false);
  const bladeLabel = group.serial
    ? `${t('repair.bladeNo')} ${group.serial}`
    : `${t('repair.blade')} ${group.label}`;

  return (
    <div style={bladeGroup}>
      <button style={bladeGroupHeader} onClick={() => setOpen((o) => !o)}>
        {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
        <span style={bladeGroupTitle}>{bladeLabel}</span>
        <span style={bladeGroupCount}>
          {group.nodes.length} {t('repair.defects')}
        </span>
      </button>

      {open && (
        <div style={bladeGroupBody}>
          {group.nodes.map((node) => (
            <DefectSection
              key={node.defect.id}
              node={node}
              locale={locale}
              t={t}
              readOnly={readOnly}
              pendingPhotoIds={pendingPhotoIds}
              onSelect={onSelect}
              onMovePhoto={onMovePhoto}
              onUploadPhoto={onUploadPhoto}
              onReorderSelected={onReorderSelected}
              onPreview={onPreview}
              onGenerateReport={onGenerateReport}
              onDownloadReport={onDownloadReport}
              hasReport={node.repairId != null && repairsWithReport.has(node.repairId)}
              onDelete={onDelete}
              onReopenDefect={onReopenDefect}
              onCompleteDefect={onCompleteDefect}
              onNotRepairedDefect={onNotRepairedDefect}
              downloading={node.repairId != null && downloadingDefectId === node.repairId}
              onSaveDefectFields={onSaveDefectFields}
              onSaveDefectSeverity={onSaveDefectSeverity}
              typeOptions={typeOptions}
              technicians={technicians}
              onSaveProgress={onSaveProgress}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Defect section (level 1) ──────────────────────────────────────────────────
