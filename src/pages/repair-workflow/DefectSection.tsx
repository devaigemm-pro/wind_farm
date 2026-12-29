import { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Download, Loader2, Lock, LockOpen, Pencil, Trash2,  X } from 'lucide-react';
import type { RepairDefectNode, RepairPhoto, Technician } from '@/services/repair.service';
import {    defectCard, defectHeader, defectIndex, defectTitle, defectRadius, defectMeta, defectCount, defectPdfBtn, defectPdfIconBtn, defectDeleteBtn, defectEditBtn, defectLockBtn, defectLockBtnLocked, defectLockBtnNotRepairedOpen, defectLockBtnNotRepaired, defectCardNotRepaired, defectHeaderNotRepaired, defectCardLocked, defectHeaderLocked, editForm, editFieldsRow, editField, editLabel, editInput, editSelect, editActions, progressBlock, editSaveBtn, editCancelBtn } from '../RepairWorkflow.styles';
import { BLADE_LABELS, formatDefectType } from './helpers';
import { StagesList } from './StagesList';

export interface DefectSectionProps {
  node: RepairDefectNode;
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
  /** True when this repair already has a persisted report → show "Download". */
  hasReport: boolean;
  onDelete?: (node: RepairDefectNode) => void;
  /** Reopen a finished defect (undefined = read-only client). */
  onReopenDefect?: (repairId: string) => Promise<void>;
  /** Lock a defect = mark it finished (undefined = read-only client). */
  onCompleteDefect?: (repairId: string) => Promise<void>;
  /** Report a defect as not repaired = red lock (undefined = read-only client). */
  onNotRepairedDefect?: (repairId: string) => Promise<void>;
  downloading: boolean;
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

export function DefectSection({
  node,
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
  hasReport,
  onDelete,
  onReopenDefect,
  onCompleteDefect,
  onNotRepairedDefect,
  downloading,
  onSaveDefectFields,
  onSaveDefectSeverity,
  typeOptions,
  technicians,
  onSaveProgress,
}: DefectSectionProps) {
  // Defects start COLLAPSED on page load; the user expands the ones they want.
  const [open, setOpen] = useState(false);
  const { defect } = node;

  // ── Per-defect repair progress state (start/final category, technician, %) ─
  // Always-visible controls (not gated by the pencil edit mode). Each combobox
  // persists immediately on change; the % input persists on blur to avoid a
  // write per keystroke. Seeded from the node's saved values.
  // A FINISHED defect (repair.status 'completed') is LOCKED: collapsed/greyed,
  // read-only content. The lock button in the header toggles it.
  // "Locked" = finished (gray lock) OR reported as not repaired (red lock): both
  // collapse the card and make it read-only; clicking the closed lock reopens.
  const isNotRepaired = node.repairStatus === 'not_repaired';
  const isCompleted = node.repairStatus === 'completed' || isNotRepaired;
  const contentReadOnly = readOnly || isCompleted;
  const canEditProgress = Boolean(onSaveProgress) && node.repairId != null && !isCompleted;
  // "Categoría de inicio" is bound to the DEFECT's severity (not the repair
  // row). 0/falsy severity is treated as "no value" (empty option), matching
  // how severity is mapped (severity: Number(...) || 0).
  const canEditSeverity = Boolean(onSaveDefectSeverity) && !isCompleted;
  const [startCat, setStartCat] = useState<string>(
    node.defect.severity ? String(node.defect.severity) : '',
  );
  const [finalCat, setFinalCat] = useState<string>(
    node.finalCategory != null ? String(node.finalCategory) : '',
  );
  const [assignedTech, setAssignedTech] = useState<string>(node.assignedTechnicianId ?? '');
  const [progress, setProgress] = useState<string>(
    node.progressPercent != null ? String(node.progressPercent) : '',
  );

  // Re-seed when the node's saved values change (e.g. after a tree refetch).
  useEffect(() => {
    setStartCat(node.defect.severity ? String(node.defect.severity) : '');
    setFinalCat(node.finalCategory != null ? String(node.finalCategory) : '');
    setAssignedTech(node.assignedTechnicianId ?? '');
    setProgress(node.progressPercent != null ? String(node.progressPercent) : '');
  }, [node.defect.severity, node.finalCategory, node.assignedTechnicianId, node.progressPercent]);

  const commitProgressField = (fields: {
    startCategory?: number | null;
    finalCategory?: number | null;
    assignedTechnicianId?: string | null;
    progressPercent?: number | null;
  }) => {
    if (!onSaveProgress || node.repairId == null) return;
    void onSaveProgress(node.repairId, fields).catch(() => {
      /* toast handled upstream */
    });
  };

  // "Categoría de inicio" writes the DEFECT's severity (NOT the repair row),
  // so it goes through onSaveDefectSeverity (updateDefectFields), not onSaveProgress.
  const handleStartCatChange = (value: string) => {
    setStartCat(value);
    if (!onSaveDefectSeverity) return;
    void onSaveDefectSeverity(node.defect.id, value === '' ? null : Number(value)).catch(() => {
      /* toast handled upstream */
    });
  };
  const handleFinalCatChange = (value: string) => {
    setFinalCat(value);
    commitProgressField({ finalCategory: value === '' ? null : Number(value) });
  };
  const handleAssignedTechChange = (value: string) => {
    setAssignedTech(value);
    commitProgressField({ assignedTechnicianId: value === '' ? null : value });
  };
  // Persist % on blur: clamp to 0-100, treat blank as null.
  const commitProgress = () => {
    const trimmed = progress.trim();
    if (trimmed === '') {
      if (node.progressPercent != null) commitProgressField({ progressPercent: null });
      return;
    }
    let n = Number(trimmed);
    if (isNaN(n)) return;
    n = Math.max(0, Math.min(100, Math.round(n)));
    if (String(n) !== String(node.progressPercent ?? '')) {
      setProgress(String(n));
      commitProgressField({ progressPercent: n });
    }
  };

  // ── Reopen-defect state (spinner while the status flips to in_progress) ───
  const [reopening, setReopening] = useState(false);
  // Lock toggle: open lock (in progress) → click marks it finished and locks it;
  // closed lock (completed) → click reopens it. Never for the read-only client.
  const lockToggleEnabled =
    node.repairId != null && (isCompleted ? Boolean(onReopenDefect) : Boolean(onCompleteDefect));
  const handleToggleLock = async () => {
    if (node.repairId == null || reopening) return;
    const action = isCompleted ? onReopenDefect : onCompleteDefect;
    if (!action) return;
    setReopening(true);
    try {
      await action(node.repairId);
      if (!isCompleted) setOpen(false); // just locked → collapse
    } catch {
      /* toast handled upstream */
    } finally {
      setReopening(false);
    }
  };
  const toggling = reopening;
  // Red lock (open state only): report the defect as NOT repaired and lock it.
  // Once locked (red closed lock, shown by the main toggle) a click reopens.
  const handleReportNotRepaired = async () => {
    if (node.repairId == null || reopening || !onNotRepairedDefect) return;
    setReopening(true);
    try {
      await onNotRepairedDefect(node.repairId);
      setOpen(false);
    } catch {
      /* toast handled upstream */
    } finally {
      setReopening(false);
    }
  };
  // ── Inline edit state for the three editable fields ──────────────────────
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editType, setEditType] = useState(defect.type);
  const [editNumber, setEditNumber] = useState(defect.defectNumber ?? '');
  const [editIdentifier, setEditIdentifier] = useState(defect.defectIdentifier ?? '');
  const canEdit = Boolean(onSaveDefectFields) && !isCompleted;

  const startEdit = () => {
    // Seed inputs from the current defect values each time edit opens.
    setEditType(defect.type);
    setEditNumber(defect.defectNumber ?? '');
    setEditIdentifier(defect.defectIdentifier ?? '');
    setOpen(true);
    setEditing(true);
  };
  const cancelEdit = () => setEditing(false);
  const saveEdit = async () => {
    if (!onSaveDefectFields || saving) return;
    setSaving(true);
    try {
      await onSaveDefectFields(defect.id, {
        type: editType,
        defectNumber: editNumber,
        defectIdentifier: editIdentifier,
      });
      setEditing(false);
    } catch {
      /* toast handled upstream; stay in edit mode so the user can retry */
    } finally {
      setSaving(false);
    }
  };

  // Type <select> options: the full list of annotation type names (coherent
  // with the Excel importer and the annotations). The defect_type_check
  // constraint now accepts all of them. Ensure the current type is always
  // present so the current value is never lost even if it's not in the list.
  const typeSelectOptions = typeOptions.includes(editType)
    ? typeOptions
    : [editType, ...typeOptions];

  const totalPhotos = node.stages.reduce((acc, s) => acc + s.photos.length, 0);
  const selectedPhotos = node.stages.reduce(
    (acc, s) => acc + s.photos.filter((p) => p.repairSelected).length,
    0,
  );
  // Correlative matching the Analyze step (e.g. "A1"); falls back to blade letter.
  const defectNumber =
    defect.defectNumber ?? (BLADE_LABELS[defect.bladePosition] || '—');
  const statusLabel =
    node.repairStatus === 'completed'
      ? t('repair.repairCompleted')
      : node.repairStatus === 'not_repaired'
        ? t('repair.notRepaired')
        : node.repairStatus === 'in_progress'
          ? t('repair.repairInProgress')
          : null;

  return (
    <div style={isCompleted ? { ...defectCard, ...(isNotRepaired ? defectCardNotRepaired : defectCardLocked) } : defectCard}>
      <button
        style={isCompleted ? { ...defectHeader, ...(isNotRepaired ? defectHeaderNotRepaired : defectHeaderLocked) } : defectHeader}
        onClick={() => {
          if (!isCompleted) setOpen((o) => !o);
        }}
      >
        {isCompleted ? null : open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
        <span style={isCompleted ? { ...defectIndex, background: '#9CA3AF' } : defectIndex}>
          {defectNumber}
        </span>
        <div style={{ flex: '1 1 220px', minWidth: 0, textAlign: 'left' }}>
          <div style={isCompleted ? { ...defectTitle, color: '#6B7280' } : defectTitle}>
            {/* Title = defect TYPE + " - " + defect_identifier (when present).
                The per-blade code (e.g. "A1") is NOT repeated here because it's
                already shown in the green badge on the left. The identifier
                (e.g. "Daño 1") comes from the spreadsheet and is appended after
                a dash when available. */}
            {defect.defectIdentifier?.trim()
              ? `${formatDefectType(defect.type, locale)} - ${defect.defectIdentifier.trim()}`
              : formatDefectType(defect.type, locale)}
          </div>
          {/* Radius = distance from root. Stored in meters (as the rest of the
              app uses it); shown in mm. */}
          <div style={defectRadius}>
            {t('repair.radius')}:{' '}
            {defect.distanceFromRoot
              ? `${Math.round(defect.distanceFromRoot * 1000).toLocaleString('es-CL')} mm`
              : '—'}
          </div>
          <div style={defectMeta}>
            {t('repair.category')} {defect.severity || '—'}
            {node.technicianName ? ` · ${node.technicianName}` : ''}
            {statusLabel ? ` · ${statusLabel}` : ''}
          </div>
        </div>
        <span style={defectCount}>
          {totalPhotos} {t('repair.photos')} · {selectedPhotos} {t('repair.selected')}
        </span>
        {(() => {
          // A defect with no repair yet has no report → disable the PDF button.
          const hasRepair = node.repairId != null;
          const disabled = downloading || !hasRepair;
          // "Generate report" always keeps its own label/behavior (generate +
          // persist + download). When a report already exists, an ADDITIONAL
          // "Download report" button is shown alongside it (fetches the
          // persisted PDF without regenerating).
          const generateLabel = t('repair.generateReport');
          const downloadLabel = t('repair.downloadReport');
          const triggerGenerate = () => {
            if (disabled || !node.repairId) return;
            onGenerateReport(node.repairId);
          };
          const triggerDownload = () => {
            if (disabled || !node.repairId) return;
            onDownloadReport(node.repairId);
          };
          return (
            <>
              {!isCompleted && (
              <span
                role="button"
                tabIndex={disabled ? -1 : 0}
                aria-disabled={disabled}
                style={{
                  ...defectPdfBtn,
                  opacity: disabled ? 0.5 : 1,
                  cursor: disabled ? 'not-allowed' : 'pointer',
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  triggerGenerate();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                    triggerGenerate();
                  }
                }}
                title={hasRepair ? generateLabel : t('repair.notStarted')}
              >
                {downloading && (
                  <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                )}
                {generateLabel}
              </span>
              )}
              {hasReport && (
                <span
                  role="button"
                  tabIndex={disabled ? -1 : 0}
                  aria-disabled={disabled}
                  style={{
                    ...defectPdfIconBtn,
                    opacity: disabled ? 0.5 : 1,
                    cursor: disabled ? 'not-allowed' : 'pointer',
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerDownload();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.stopPropagation();
                      triggerDownload();
                    }
                  }}
                  title={downloadLabel}
                  aria-label={downloadLabel}
                >
                  {downloading ? (
                    <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                  ) : (
                    <Download size={14} />
                  )}
                </span>
              )}
            </>
          );
        })()}
        {canEdit && !editing && (
          <span
            role="button"
            tabIndex={0}
            style={defectEditBtn}
            onClick={(e) => {
              e.stopPropagation();
              startEdit();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                startEdit();
              }
            }}
            title={t('repair.editDefect')}
          >
            <Pencil size={14} />
            {t('repair.editDefect')}
          </span>
        )}
        {!readOnly && !isCompleted && onDelete && (
          <span
            role="button"
            tabIndex={0}
            style={defectDeleteBtn}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(node);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                onDelete(node);
              }
            }}
            title={t('repair.deleteDefect')}
          >
            <Trash2 size={14} />
            {t('repair.deleteDefect')}
          </span>
        )}
        {node.repairId != null && (
          <span
            role="button"
            tabIndex={lockToggleEnabled ? 0 : -1}
            aria-disabled={!lockToggleEnabled}
            style={{
              ...defectLockBtn,
              ...(isCompleted ? (isNotRepaired ? defectLockBtnNotRepaired : defectLockBtnLocked) : null),
              opacity: toggling ? 0.5 : 1,
              cursor: lockToggleEnabled && !toggling ? 'pointer' : 'default',
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (lockToggleEnabled && !toggling) void handleToggleLock();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                if (lockToggleEnabled && !toggling) void handleToggleLock();
              }
            }}
            title={isCompleted ? t('repair.reopenDefect') : t('repair.completeDefect')}
            aria-label={isCompleted ? t('repair.reopenDefect') : t('repair.completeDefect')}
          >
            {toggling ? (
              <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
            ) : isCompleted ? (
              <Lock size={16} />
            ) : (
              <LockOpen size={16} />
            )}
          </span>
        )}
        {node.repairId != null && !isCompleted && onNotRepairedDefect && (
          <span
            role="button"
            tabIndex={toggling ? -1 : 0}
            aria-disabled={toggling}
            style={{
              ...defectLockBtn,
              ...defectLockBtnNotRepairedOpen,
              opacity: toggling ? 0.5 : 1,
              cursor: toggling ? 'default' : 'pointer',
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (!toggling) void handleReportNotRepaired();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                if (!toggling) void handleReportNotRepaired();
              }
            }}
            title={t('repair.markNotRepaired')}
            aria-label={t('repair.markNotRepaired')}
          >
            <LockOpen size={16} />
          </span>
        )}
      </button>

      {/* Always-visible per-defect repair progress controls (start/final
          category, assigned technician, progress %). Shown right below the
          defect header and BEFORE the stages. Read-only for the client. */}
      {!isCompleted && (
      <div style={progressBlock}>
        <label style={editField}>
          <span style={editLabel}>{t('repair.startCategory')}</span>
          <select
            style={editSelect}
            value={startCat}
            onChange={(e) => handleStartCatChange(e.target.value)}
            disabled={!canEditSeverity}
          >
            <option value="">—</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                Cat {n}
              </option>
            ))}
          </select>
        </label>
        <label style={editField}>
          <span style={editLabel}>{t('repair.finalCategory')}</span>
          <select
            style={editSelect}
            value={finalCat}
            onChange={(e) => handleFinalCatChange(e.target.value)}
            disabled={!canEditProgress}
          >
            <option value="">—</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                Cat {n}
              </option>
            ))}
          </select>
        </label>
        <label style={editField}>
          <span style={editLabel}>{t('repair.assignedTechnician')}</span>
          <select
            style={editSelect}
            value={assignedTech}
            onChange={(e) => handleAssignedTechChange(e.target.value)}
            disabled={!canEditProgress}
          >
            <option value="">—</option>
            {technicians.map((tech) => (
              <option key={tech.id} value={tech.id}>
                {tech.name}
              </option>
            ))}
          </select>
        </label>
        <label style={editField}>
          <span style={editLabel}>{t('repair.progressPercent')}</span>
          <input
            type="number"
            min={0}
            max={100}
            style={editInput}
            value={progress}
            onChange={(e) => setProgress(e.target.value)}
            onBlur={commitProgress}
            disabled={!canEditProgress}
            placeholder="0-100"
          />
        </label>
      </div>
      )}

      {editing && (
        <div style={editForm}>
          <div style={editFieldsRow}>
            <label style={editField}>
              <span style={editLabel}>{t('repair.editType')}</span>
              <select
                style={editSelect}
                value={editType}
                onChange={(e) => setEditType(e.target.value)}
                disabled={saving}
              >
                {typeSelectOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatDefectType(opt, locale)}
                  </option>
                ))}
              </select>
            </label>
            <label style={editField}>
              <span style={editLabel}>{t('repair.editDefectNumber')}</span>
              <input
                type="text"
                style={editInput}
                value={editNumber}
                onChange={(e) => setEditNumber(e.target.value)}
                disabled={saving}
                placeholder="C1"
              />
            </label>
            <label style={editField}>
              <span style={editLabel}>{t('repair.editDefectIdentifier')}</span>
              <input
                type="text"
                style={editInput}
                value={editIdentifier}
                onChange={(e) => setEditIdentifier(e.target.value)}
                disabled={saving}
                placeholder="Daño1 ..."
              />
            </label>
          </div>
          <div style={editActions}>
            <button type="button" style={editCancelBtn} onClick={cancelEdit} disabled={saving}>
              <X size={14} /> {t('repair.editCancel')}
            </button>
            <button type="button" style={editSaveBtn} onClick={saveEdit} disabled={saving}>
              {saving ? (
                <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
              ) : (
                <Check size={14} />
              )}
              {t('repair.editSave')}
            </button>
          </div>
        </div>
      )}

      {open && !isCompleted && (
        <StagesList
          node={node}
          t={t}
          readOnly={contentReadOnly}
          pendingPhotoIds={pendingPhotoIds}
          onSelect={onSelect}
          onMovePhoto={onMovePhoto}
          onUploadPhoto={onUploadPhoto}
          onReorderSelected={onReorderSelected}
          onPreview={onPreview}
        />
      )}
    </div>
  );
}

// ─── Stages list (owns the shared cross-stage move highlight) ───────────────────
