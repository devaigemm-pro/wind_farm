import { useState, useMemo, useCallback, useRef, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  Upload,
  UploadCloud,
  FileSpreadsheet,
  ExternalLink,
  Download,
  Loader2,
  Camera,
  Images,
  History,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { Button, Badge, Skeleton } from '@/components/atoms';
import { EmptyState, TabBar } from '@/components/molecules';
import { useLanguage } from '@/components/design-system';
import { useToast } from '@/store/toastStore';
import {
  useImportRepairCampaign,
  useDefectImports,
  useDefectImportRows,
} from '@/hooks/useImportRepairCampaign';
import { useWindFarms } from '@/hooks/useWindFarms';
import { useTurbines } from '@/hooks/useTurbines';
import { useImportTurbines } from '@/hooks/useImportTurbines';
import { droneUploadService } from '@/services/drone-upload.service';
import { downloadDefectTemplate } from '@/services/repair-import.service';
import { downloadTurbineTemplate } from '@/services/turbine-import.service';
import { BLADE_FACE_LABELS } from '@/types';
import type { CampaignStatus, UploadRecord, BladeFace } from '@/types';
import type { BadgeVariant } from '@/components/atoms';
import type { RepairImportSummary } from '@/services/repair-import.service';

/**
 * Upload sync status derived from campaign.status:
 *  - 'awaiting_photos'          → sync still in progress (photos still arriving)
 *  - any other status           → upload finished
 */
type SyncState = 'in_progress' | 'uploaded';

function syncStateFor(status: CampaignStatus): SyncState {
  return status === 'awaiting_photos' ? 'in_progress' : 'uploaded';
}

const SYNC_STATE_BADGE_MAP: Record<SyncState, BadgeVariant> = {
  in_progress: 'warning',
  uploaded: 'success',
};

type TabId = 'photos' | 'defects' | 'turbines';

// ─── Shared styles ──────────────────────────────────────────────────────────

const pageStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  fontFamily: 'var(--font-family-sans)',
  backgroundColor: 'var(--color-neutral-50)',
};

const headerStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-1)',
  padding: 'var(--space-4) var(--space-5) var(--space-2)',
  backgroundColor: 'var(--color-neutral-0)',
  flexShrink: 0,
};

const headerTitleStyle: React.CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-xl)',
  fontWeight: 700,
  color: '#111827',
  borderLeft: '4px solid #5A8F5A',
  paddingLeft: '12px',
};

const tabBarWrapperStyle: React.CSSProperties = {
  padding: '0 var(--space-5)',
  backgroundColor: 'var(--color-neutral-0)',
  borderBottom: '1px solid var(--color-neutral-200)',
  flexShrink: 0,
};

/** Scrollable tab body. */
const tableContainerStyle: React.CSSProperties = {
  flex: 1,
  overflow: 'auto',
  padding: 'var(--space-5)',
};

/** Action panel on the left, results on the right; stacks on narrow screens. */
const twoColStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'flex-start',
  gap: 'var(--space-4)',
};

const sideColStyle: React.CSSProperties = {
  flex: '0 1 360px',
  minWidth: '300px',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-4)',
};

const mainColStyle: React.CSSProperties = {
  flex: '1 1 560px',
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-4)',
};

const cardStyle: React.CSSProperties = {
  backgroundColor: 'var(--color-neutral-0)',
  border: '1px solid var(--color-neutral-200)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: '0 1px 2px rgba(16, 24, 40, 0.05)',
  overflow: 'hidden',
};

const cardBodyStyle: React.CSSProperties = {
  padding: 'var(--space-4)',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-4)',
};

const tableStyle: React.CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: 'var(--text-sm)',
};

const thStyle: React.CSSProperties = {
  textAlign: 'left',
  padding: 'var(--space-3) var(--space-4)',
  fontSize: '11px',
  fontWeight: 600,
  color: 'var(--color-neutral-500)',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  backgroundColor: 'var(--color-neutral-50)',
  borderBottom: '1px solid var(--color-neutral-200)',
  userSelect: 'none',
  whiteSpace: 'nowrap',
};

const tdStyle: React.CSSProperties = {
  padding: 'var(--space-3) var(--space-4)',
  color: 'var(--color-neutral-700)',
  borderBottom: '1px solid var(--color-neutral-100)',
};

const rowStyle: React.CSSProperties = {
  cursor: 'pointer',
  transition: `background-color var(--duration-fast) var(--easing-default)`,
};

const rowHover = {
  onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
    e.currentTarget.style.backgroundColor = 'rgba(90, 143, 90, 0.04)';
  },
  onMouseLeave: (e: React.MouseEvent<HTMLElement>) => {
    e.currentTarget.style.backgroundColor = '';
  },
};

const paginationStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: 'var(--space-3)',
  padding: 'var(--space-3) var(--space-4)',
  borderTop: '1px solid var(--color-neutral-100)',
  flexShrink: 0,
};

const pageIndicatorStyle: React.CSSProperties = {
  fontSize: 'var(--text-sm)',
  color: 'var(--color-neutral-600)',
};

const selectStyle: React.CSSProperties = {
  width: '100%',
  padding: 'var(--space-2) var(--space-3)',
  fontSize: 'var(--text-sm)',
  fontFamily: 'var(--font-family-sans)',
  border: '1px solid var(--color-neutral-200)',
  borderRadius: 'var(--radius-md)',
  backgroundColor: 'var(--color-neutral-0, #fff)',
  color: 'var(--color-neutral-800)',
};

const dropZoneStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  textAlign: 'center',
  gap: 'var(--space-2)',
  padding: 'var(--space-6) var(--space-4)',
  border: '2px dashed var(--color-neutral-200)',
  borderRadius: 'var(--radius-lg)',
  backgroundColor: 'var(--color-neutral-50)',
  transition: 'all var(--duration-normal) var(--easing-default)',
};

const dropZoneActiveStyle: React.CSSProperties = {
  borderColor: '#5A8F5A',
  backgroundColor: 'rgba(90, 143, 90, 0.06)',
};

const dropIconStyle: React.CSSProperties = {
  width: '48px',
  height: '48px',
  borderRadius: '50%',
  backgroundColor: 'rgba(90, 143, 90, 0.12)',
  color: '#3F6B3F',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const hintStyle: React.CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-xs)',
  color: 'var(--color-neutral-500)',
  lineHeight: 1.5,
};

const optionChip: React.CSSProperties = {
  padding: '6px 12px',
  borderRadius: '20px',
  border: '1px solid var(--color-neutral-200)',
  backgroundColor: 'var(--color-neutral-0)',
  color: 'var(--color-neutral-600)',
  fontSize: 'var(--text-xs)',
  fontWeight: 500,
  fontFamily: 'var(--font-family-sans)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

const optionChipActive: React.CSSProperties = {
  ...optionChip,
  border: '1px solid #5A8F5A',
  backgroundColor: 'rgba(90, 143, 90, 0.08)',
  color: '#3F6B3F',
  fontWeight: 600,
};

const countBadgeStyle: React.CSSProperties = {
  fontSize: 'var(--text-xs)',
  fontWeight: 600,
  color: '#3F6B3F',
  backgroundColor: 'rgba(90, 143, 90, 0.10)',
  borderRadius: '12px',
  padding: '2px 10px',
};

const pillStyle: React.CSSProperties = {
  display: 'inline-block',
  minWidth: '28px',
  textAlign: 'center',
  padding: '2px 8px',
  borderRadius: '12px',
  fontSize: 'var(--text-xs)',
  fontWeight: 600,
  backgroundColor: 'var(--color-neutral-100)',
  color: 'var(--color-neutral-600)',
  fontVariantNumeric: 'tabular-nums',
};

const primaryBtnStyle: React.CSSProperties = {
  backgroundColor: '#5A8F5A',
  color: '#ffffff',
  border: 'none',
};

// ─── Small layout helpers ───────────────────────────────────────────────────

function CardHeader({
  icon: Icon,
  title,
  subtitle,
  count,
  action,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  count?: number;
  action?: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-3)',
        padding: 'var(--space-3) var(--space-4)',
        borderBottom: '1px solid var(--color-neutral-100)',
      }}
    >
      <span
        style={{
          width: '32px',
          height: '32px',
          borderRadius: '8px',
          backgroundColor: 'rgba(90, 143, 90, 0.12)',
          color: '#3F6B3F',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <Icon size={16} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <h2 style={{ margin: 0, fontSize: 'var(--text-sm)', fontWeight: 700, color: '#111827' }}>
            {title}
          </h2>
          {count != null && <span style={countBadgeStyle}>{count}</span>}
        </div>
        {subtitle && <p style={{ ...hintStyle, marginTop: '2px' }}>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/** Numbered step label: "1  Campaña". */
function StepField({
  n,
  label,
  done,
  children,
}: {
  n: number;
  label: string;
  done?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
        <span
          style={{
            width: '20px',
            height: '20px',
            borderRadius: '50%',
            fontSize: '11px',
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: done ? '#5A8F5A' : 'var(--color-neutral-100)',
            color: done ? '#ffffff' : 'var(--color-neutral-500)',
            flexShrink: 0,
          }}
        >
          {n}
        </span>
        <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-neutral-700)' }}>
          {label}
        </span>
      </span>
      {children}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// UploadsPage — two tabs: inspection photos & defect spreadsheet
// ═══════════════════════════════════════════════════════════════════════════

export function UploadsPage() {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<TabId>('photos');

  const { data, isLoading } = useQuery({
    queryKey: ['upload-records'],
    queryFn: () => droneUploadService.getUploadRecords(),
  });

  const records = useMemo<UploadRecord[]>(() => data ?? [], [data]);

  const tabs = useMemo(
    () => [
      { id: 'photos', label: t('uploads.tabPhotos') },
      { id: 'defects', label: t('uploads.tabDefects') },
      { id: 'turbines', label: t('uploads.tabTurbines') },
    ],
    [t],
  );

  return (
    <div style={pageStyle}>
      {/* Header */}
      <div style={headerStyle}>
        <h1 style={headerTitleStyle}>{t('page.uploads')}</h1>
        <p style={{ ...hintStyle, paddingLeft: '16px' }}>{t('uploads.pageSubtitle')}</p>
      </div>

      {/* Tabs */}
      <div style={tabBarWrapperStyle}>
        <TabBar
          tabs={tabs}
          activeTab={activeTab}
          onChange={(id) => setActiveTab(id as TabId)}
        />
      </div>

      {activeTab === 'photos' && <PhotosTab records={records} isLoading={isLoading} />}
      {activeTab === 'defects' && <DefectsTab />}
      {activeTab === 'turbines' && <TurbinesTab />}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Tab 1 — Inspection photos
// ═══════════════════════════════════════════════════════════════════════════

interface PhotosTabProps {
  records: UploadRecord[];
  isLoading: boolean;
}

function PhotosTab({ records, isLoading }: PhotosTabProps) {
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [page, setPage] = useState(1);
  const pageSize = 20;

  const totalCount = records.length;
  const totalPages = Math.ceil(totalCount / pageSize);

  const pagedRecords = useMemo(
    () => records.slice((page - 1) * pageSize, page * pageSize),
    [records, page],
  );

  const SYNC_STATE_LABELS: Record<SyncState, string> = {
    in_progress: t('uploads.statusInProgress'),
    uploaded: t('uploads.statusUploaded'),
  };

  const handleRowClick = useCallback(
    (campaignId: string) => {
      navigate(`/campaigns/${campaignId}/upload`);
    },
    [navigate],
  );

  const turbineLabel = useCallback(
    (names: string[]): string => {
      if (names.length === 0) return '—';
      if (names.length === 1) return names[0]!;
      return `${names[0]} +${names.length - 1} ${t('uploads.moreTurbines')}`;
    },
    [t],
  );

  if (isLoading) {
    return (
      <div style={tableContainerStyle}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} variant="rect" height="48px" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div style={tableContainerStyle}>
      <div style={twoColStyle}>
        {/* Left: upload action */}
        <div style={sideColStyle}>
          <PhotoUploadPanel records={records} />
        </div>

        {/* Right: uploads list */}
        <div style={mainColStyle}>
          <div style={cardStyle}>
            <CardHeader icon={Images} title={t('uploads.recentUploads')} count={totalCount} />
            {records.length === 0 ? (
              <EmptyState
                icon={Upload}
                title={t('uploads.noFound')}
                description={t('uploads.noFoundDesc')}
              />
            ) : (
              <>
                <div style={{ overflowX: 'auto' }}>
                  <table style={tableStyle} role="grid" aria-label="Uploads list">
                    <thead>
                      <tr>
                        <th style={thStyle}>{t('uploads.campaign')}</th>
                        <th style={thStyle}>{t('uploads.turbine')}</th>
                        <th style={thStyle}>{t('uploads.farm')}</th>
                        <th style={{ ...thStyle, textAlign: 'center' }}>{t('uploads.photos')}</th>
                        <th style={thStyle}>{t('uploads.uploadedBy')}</th>
                        <th style={thStyle}>{t('uploads.date')}</th>
                        <th style={thStyle}>{t('uploads.status')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedRecords.map((record) => {
                        const state = syncStateFor(record.status);
                        return (
                          <tr
                            key={record.campaignId}
                            style={rowStyle}
                            {...rowHover}
                            onClick={() => handleRowClick(record.campaignId)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleRowClick(record.campaignId);
                              }
                            }}
                            tabIndex={0}
                            role="row"
                            aria-label={`Upload ${record.campaignName}`}
                          >
                            <td style={{ ...tdStyle, fontWeight: 600, color: '#111827' }}>
                              {record.campaignName || '—'}
                            </td>
                            <td style={tdStyle}>{turbineLabel(record.turbineNames)}</td>
                            <td style={tdStyle}>{record.windFarmName ?? '—'}</td>
                            <td style={{ ...tdStyle, textAlign: 'center' }}>
                              <span style={pillStyle}>{record.photoCount}</span>
                            </td>
                            <td style={tdStyle}>{record.uploadedBy ?? '—'}</td>
                            <td style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                              {record.uploadedAt
                                ? new Date(record.uploadedAt).toLocaleDateString()
                                : '—'}
                            </td>
                            <td style={tdStyle}>
                              <Badge variant={SYNC_STATE_BADGE_MAP[state]}>
                                {SYNC_STATE_LABELS[state]}
                              </Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div style={paginationStyle}>
                    <span style={pageIndicatorStyle}>
                      {t('inspections.page')} {page} {t('general.of')} {totalPages}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={ChevronLeft}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page <= 1}
                      aria-label={t('general.previous')}
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={ChevronRight}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={page >= totalPages}
                      aria-label={t('general.next')}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Photo upload panel (dropzone + selects) ─────────────────────────────────

interface PhotoUploadPanelProps {
  records: UploadRecord[];
}

function PhotoUploadPanel({ records }: PhotoUploadPanelProps) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [campaignId, setCampaignId] = useState('');
  const [bladeId, setBladeId] = useState('');
  const [face, setFace] = useState<BladeFace | ''>('');
  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Blades of the selected campaign, resolved from the upload-progress RPC
  // (unique by bladeId — the RPC returns one row per blade+face).
  const { data: progress } = useQuery({
    queryKey: ['upload-progress', campaignId],
    queryFn: () => droneUploadService.getUploadProgress(campaignId),
    enabled: !!campaignId,
  });

  const blades = useMemo(() => {
    const seen = new Map<string, number>();
    for (const p of progress ?? []) {
      if (!seen.has(p.bladeId)) seen.set(p.bladeId, p.bladePosition);
    }
    return Array.from(seen.entries()).map(([id, position]) => ({ id, position }));
  }, [progress]);

  const faces = useMemo<BladeFace[]>(
    () => Object.keys(BLADE_FACE_LABELS) as BladeFace[],
    [],
  );

  const canUpload = !!campaignId && !!bladeId && !!face && !isUploading;

  const uploadFiles = useCallback(
    async (files: File[]) => {
      if (!campaignId || !bladeId || !face) {
        toast.warning(t('uploads.pickCampaignFirst'));
        return;
      }
      const images = files.filter((f) => f.type.startsWith('image/'));
      if (images.length === 0) return;

      setIsUploading(true);
      let ok = 0;
      let failed = 0;
      let firstError = '';
      let baseOrder: number;
      try {
        baseOrder = await droneUploadService.getNextFlightPlanOrder(campaignId, bladeId, face);
      } catch (err) {
        console.error('[UploadsPage] could not read next photo order', err);
        setIsUploading(false);
        toast.error(err instanceof Error ? err.message : t('uploads.uploadPhotosFailed'));
        return;
      }
      for (let i = 0; i < images.length; i++) {
        const file = images[i]!;
        try {
          await droneUploadService.uploadPhoto(file, {
            campaignId,
            bladeId,
            face,
            radialPosition: 0,
            flightPlanOrder: baseOrder + i,
            filename: file.name,
            capturedAt: new Date().toISOString(),
            metadata: { source: 'manual-upload' },
          });
          ok += 1;
        } catch (err) {
          failed += 1;
          console.error('[UploadsPage] photo upload failed', file.name, err);
          if (!firstError && err instanceof Error) firstError = err.message;
        }
      }
      setIsUploading(false);

      if (ok > 0) {
        toast.success(t('uploads.uploadPhotosSuccess').replace('{n}', String(ok)));
      }
      if (failed > 0) {
        toast.error(firstError ? `${t('uploads.uploadPhotosFailed')}: ${firstError}` : t('uploads.uploadPhotosFailed'));
      }
      void queryClient.invalidateQueries({ queryKey: ['upload-progress', campaignId] });
    },
    [campaignId, bladeId, face, toast, t, queryClient],
  );

  const handleDragOver = useCallback((e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      if (!canUpload) return;
      const files = Array.from(e.dataTransfer.files);
      if (files.length > 0) void uploadFiles(files);
    },
    [canUpload, uploadFiles],
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files ? Array.from(e.target.files) : [];
      e.target.value = '';
      if (files.length > 0) void uploadFiles(files);
    },
    [uploadFiles],
  );

  return (
    <div style={cardStyle}>
      <CardHeader icon={Camera} title={t('uploads.uploadPhotosTitle')} subtitle={t('uploads.photosPanelHint')} />
      <div style={cardBodyStyle}>
        <StepField n={1} label={t('uploads.campaign')} done={!!campaignId}>
          <select
            style={selectStyle}
            value={campaignId}
            onChange={(e) => {
              setCampaignId(e.target.value);
              setBladeId('');
            }}
            aria-label={t('uploads.selectCampaign')}
          >
            <option value="">{t('uploads.selectCampaign')}</option>
            {records.map((r) => (
              <option key={r.campaignId} value={r.campaignId}>
                {r.campaignName || r.campaignId}
              </option>
            ))}
          </select>
        </StepField>

        <StepField n={2} label={t('uploads.blade')} done={!!bladeId}>
          {!campaignId ? (
            <p style={hintStyle}>{t('uploads.pickCampaignFirst')}</p>
          ) : blades.length === 0 ? (
            <p style={hintStyle}>{t('uploads.noBlades')}</p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }} role="radiogroup" aria-label={t('uploads.selectBlade')}>
              {blades.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={bladeId === b.id}
                  style={bladeId === b.id ? optionChipActive : optionChip}
                  onClick={() => setBladeId(b.id)}
                >
                  {t('uploads.bladePosition').replace('{n}', String(b.position))}
                </button>
              ))}
            </div>
          )}
        </StepField>

        <StepField n={3} label={t('uploads.face')} done={!!face}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }} role="radiogroup" aria-label={t('uploads.selectFace')}>
            {faces.map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={face === f}
                disabled={!campaignId}
                style={{
                  ...(face === f ? optionChipActive : optionChip),
                  opacity: campaignId ? 1 : 0.5,
                  cursor: campaignId ? 'pointer' : 'not-allowed',
                }}
                onClick={() => setFace(f)}
              >
                {BLADE_FACE_LABELS[f]}
              </button>
            ))}
          </div>
        </StepField>

        {/* Dropzone */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          style={{
            ...dropZoneStyle,
            ...(isDragOver ? dropZoneActiveStyle : {}),
            opacity: canUpload || isUploading ? 1 : 0.6,
          }}
          role="region"
          aria-label={t('uploads.uploadPhotosTitle')}
        >
          <span style={dropIconStyle}>
            <UploadCloud size={22} aria-hidden="true" />
          </span>
          <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--color-neutral-600)' }}>
            {isDragOver ? t('uploads.dropHere') : t('uploads.dragAndDrop')}
          </p>
          <p style={hintStyle}>JPG · PNG</p>
          <Button
            variant="secondary"
            size="sm"
            icon={Upload}
            onClick={() => fileInputRef.current?.click()}
            disabled={!canUpload}
            loading={isUploading}
            style={canUpload ? primaryBtnStyle : undefined}
          >
            {isUploading ? t('uploads.uploadingPhotos') : t('uploads.addPhotos')}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png"
            multiple
            onChange={handleFileInput}
            style={{ display: 'none' }}
            aria-hidden="true"
          />
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Tab 2 — Defects (spreadsheet import)
// ═══════════════════════════════════════════════════════════════════════════

function DefectsTab() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const toast = useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [summary, setSummary] = useState<RepairImportSummary | null>(null);
  const [selectedImportId, setSelectedImportId] = useState<string | null>(null);
  const importRepair = useImportRepairCampaign();

  // Import target: park → turbine (turbine depends on the selected park and
  // resets whenever the park changes). Both required to enable the import.
  const [windFarmId, setWindFarmId] = useState('');
  const [turbineId, setTurbineId] = useState('');
  const { data: windFarms } = useWindFarms();
  const { data: turbines } = useTurbines(windFarmId);

  const { data: imports, isLoading: isLoadingImports } = useDefectImports();
  const { data: importRows, isLoading: isLoadingRows } = useDefectImportRows(selectedImportId);

  const handleImportClick = useCallback(() => {
    if (!windFarmId || !turbineId) {
      toast.warning(t('uploads.pickFarmTurbineFirst'));
      return;
    }
    fileInputRef.current?.click();
  }, [windFarmId, turbineId, toast, t]);

  const handleFileSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (!windFarmId || !turbineId) {
        toast.warning(t('uploads.pickFarmTurbineFirst'));
        return;
      }

      const windFarmName = (windFarms ?? []).find((f) => f.id === windFarmId)?.name;
      const turbineName = (turbines ?? []).find((tb) => tb.id === turbineId)?.name;

      try {
        const result = await importRepair.mutateAsync({
          file,
          windFarmId,
          turbineId,
          windFarmName,
          turbineName,
        });
        setSummary(result);
        if (result.errores.length === 0) {
          toast.success(
            t('uploads.importSuccess')
              .replace('{ok}', String(result.ok))
              .replace('{campaigns}', String(result.campanias.length)),
          );
        } else {
          toast.warning(
            t('uploads.importPartial')
              .replace('{ok}', String(result.ok))
              .replace('{errors}', String(result.errores.length)),
          );
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t('uploads.importFailed'));
      }
    },
    [importRepair, toast, t, windFarmId, turbineId, windFarms, turbines],
  );

  const statCardStyle: React.CSSProperties = {
    flex: 1,
    minWidth: '120px',
    padding: 'var(--space-3) var(--space-4)',
    backgroundColor: 'var(--color-neutral-50)',
    border: '1px solid var(--color-neutral-100)',
    borderRadius: 'var(--radius-md)',
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
  };

  const statValueStyle: React.CSSProperties = {
    fontSize: 'var(--text-xl)',
    fontWeight: 700,
    color: '#111827',
    fontVariantNumeric: 'tabular-nums',
  };

  const statLabelStyle: React.CSSProperties = {
    fontSize: 'var(--text-xs)',
    color: 'var(--color-neutral-500)',
  };

  const canImport = !!windFarmId && !!turbineId && !importRepair.isPending;

  return (
    <div style={tableContainerStyle}>
      <div style={twoColStyle}>
        {/* Left: import action */}
        <div style={sideColStyle}>
          <div style={cardStyle}>
            <CardHeader icon={FileSpreadsheet} title={t('uploads.tabDefects')} subtitle={t('uploads.noImportYet')} />
            <div style={cardBodyStyle}>
              <StepField n={1} label={t('uploads.farm')} done={!!windFarmId}>
                <select
                  style={selectStyle}
                  value={windFarmId}
                  onChange={(e) => {
                    setWindFarmId(e.target.value);
                    setTurbineId('');
                  }}
                  aria-label={t('uploads.selectFarm')}
                >
                  <option value="">{t('uploads.selectFarm')}</option>
                  {(windFarms ?? []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </StepField>

              {/* Turbine select — depends on the selected park */}
              <StepField n={2} label={t('uploads.turbineLabel')} done={!!turbineId}>
                <select
                  style={selectStyle}
                  value={turbineId}
                  onChange={(e) => setTurbineId(e.target.value)}
                  disabled={!windFarmId}
                  aria-label={t('uploads.selectTurbine')}
                >
                  <option value="">{t('uploads.selectTurbine')}</option>
                  {(turbines ?? []).map((tb) => (
                    <option key={tb.id} value={tb.id}>
                      {tb.name}
                    </option>
                  ))}
                </select>
              </StepField>

              <StepField n={3} label={t('uploads.importRepair')}>
                <div style={{ ...dropZoneStyle, opacity: canImport ? 1 : 0.6 }}>
                  <span style={dropIconStyle}>
                    {importRepair.isPending ? (
                      <Loader2 size={22} style={{ animation: 'spin 1s linear infinite' }} aria-hidden="true" />
                    ) : (
                      <UploadCloud size={22} aria-hidden="true" />
                    )}
                  </span>
                  <p style={hintStyle}>
                    {windFarmId && turbineId ? t('uploads.importRepairHint') : t('uploads.pickFarmTurbineFirst')}
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={Upload}
                    onClick={handleImportClick}
                    disabled={importRepair.isPending}
                    loading={importRepair.isPending}
                    title={t('uploads.importRepairHint')}
                    style={canImport ? primaryBtnStyle : undefined}
                  >
                    {t('uploads.selectXlsx')}
                  </Button>
                </div>
              </StepField>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx"
                onChange={handleFileSelected}
                style={{ display: 'none' }}
                aria-hidden="true"
              />
              <Button
                variant="secondary"
                size="sm"
                icon={Download}
                onClick={() => void downloadDefectTemplate()}
                title={t('uploads.downloadTemplateHint')}
              >
                {t('uploads.downloadTemplate')}
              </Button>
            </div>
          </div>
        </div>

        {/* Right: result of the last import + history */}
        <div style={mainColStyle}>
          {summary && (
            <div style={cardStyle}>
              <CardHeader icon={FileSpreadsheet} title={t('uploads.importSummaryTitle')} />
              <div style={cardBodyStyle}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
                  <div style={statCardStyle}>
                    <span style={statValueStyle}>{summary.total}</span>
                    <span style={statLabelStyle}>{t('uploads.summaryTotal')}</span>
                  </div>
                  <div style={statCardStyle}>
                    <span style={{ ...statValueStyle, color: '#3F6B3F' }}>{summary.ok}</span>
                    <span style={statLabelStyle}>{t('uploads.summaryOk')}</span>
                  </div>
                  <div style={statCardStyle}>
                    <span
                      style={{
                        ...statValueStyle,
                        color: summary.errores.length > 0 ? 'var(--color-danger-500, #ef4444)' : '#111827',
                      }}
                    >
                      {summary.errores.length}
                    </span>
                    <span style={statLabelStyle}>{t('uploads.summaryErrors')}</span>
                  </div>
                </div>

                {/* Affected repair campaigns */}
                {summary.campanias.length > 0 && (
                  <div>
                    <h3
                      style={{
                        margin: '0 0 var(--space-2) 0',
                        fontSize: 'var(--text-xs)',
                        fontWeight: 600,
                        color: 'var(--color-neutral-700)',
                      }}
                    >
                      {t('uploads.affectedCampaigns')} ({summary.campanias.length})
                    </h3>
                    <table style={tableStyle} role="grid" aria-label="Affected repair campaigns">
                      <thead>
                        <tr>
                          <th style={thStyle}>{t('uploads.turbine')}</th>
                          <th style={thStyle}>{t('uploads.campaign')}</th>
                          <th style={thStyle} />
                        </tr>
                      </thead>
                      <tbody>
                        {summary.campanias.map((c) => (
                          <tr key={c.campaignId}>
                            <td style={tdStyle}>{c.turbina || '—'}</td>
                            <td style={{ ...tdStyle, fontWeight: 600, color: '#111827' }}>{c.nombre || c.campaignId}</td>
                            <td style={{ ...tdStyle, textAlign: 'right' }}>
                              <Button
                                variant="secondary"
                                size="sm"
                                icon={ExternalLink}
                                onClick={() => navigate(`/repairs/${c.campaignId}`)}
                              >
                                {t('uploads.viewRepair')}
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Row-level errors */}
                {summary.errores.length > 0 && (
                  <div
                    style={{
                      padding: 'var(--space-3) var(--space-4)',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: 'var(--color-danger-50, #fef2f2)',
                      fontSize: 'var(--text-sm)',
                      color: 'var(--color-neutral-800)',
                    }}
                    role="alert"
                  >
                    <div style={{ fontWeight: 600, marginBottom: 'var(--space-2)' }}>
                      {t('uploads.importErrors')} ({summary.errores.length})
                    </div>
                    <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
                      {summary.errores.map((err) => (
                        <li key={err.fila}>
                          {t('uploads.importRow')} {err.fila}: {err.motivo}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Persistent import history (all users) */}
          <div style={cardStyle}>
            {selectedImportId ? (
              <>
                <CardHeader
                  icon={FileSpreadsheet}
                  title={t('uploads.importDetailTitle')}
                  count={importRows?.length}
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={ChevronLeft}
                      onClick={() => setSelectedImportId(null)}
                    >
                      {t('uploads.backToHistory')}
                    </Button>
                  }
                />
                {isLoadingRows ? (
                  <div style={{ ...cardBodyStyle, gap: 'var(--space-2)' }}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Skeleton key={i} variant="rect" height="40px" />
                    ))}
                  </div>
                ) : (importRows ?? []).length === 0 ? (
                  <EmptyState
                    icon={FileSpreadsheet}
                    title={t('uploads.importDetailTitle')}
                    description={t('uploads.importRowsEmpty')}
                  />
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={tableStyle} role="grid" aria-label="Import detail rows">
                      <thead>
                        <tr>
                          <th style={thStyle}>{t('uploads.rowNumber')}</th>
                          <th style={thStyle}>{t('uploads.turbine')}</th>
                          <th style={thStyle}>{t('uploads.farm')}</th>
                          <th style={thStyle}>{t('uploads.rowLocation')}</th>
                          <th style={thStyle}>{t('uploads.rowIdentifier')}</th>
                          <th style={thStyle}>{t('uploads.rowSerial')}</th>
                          <th style={thStyle}>{t('uploads.rowSide')}</th>
                          <th style={thStyle}>{t('uploads.rowType')}</th>
                          <th style={thStyle}>{t('uploads.rowStatus')}</th>
                          <th style={thStyle}>{t('uploads.rowReason')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(importRows ?? []).map((r) => {
                          const isError = r.status === 'error';
                          return (
                            <tr
                              key={r.id}
                              style={{
                                backgroundColor: isError ? 'var(--color-danger-50, #fef2f2)' : undefined,
                              }}
                            >
                              <td style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums' }}>{r.fila ?? '—'}</td>
                              <td style={tdStyle}>{r.turbina || '—'}</td>
                              <td style={tdStyle}>{r.parque || '—'}</td>
                              <td style={tdStyle}>{r.ubicacionDanio || '—'}</td>
                              <td style={tdStyle}>{r.defectIdentifier || '—'}</td>
                              <td style={tdStyle}>{r.serialPala || '—'}</td>
                              <td style={tdStyle}>{r.lado || '—'}</td>
                              <td style={tdStyle}>{r.tipo || '—'}</td>
                              <td style={tdStyle}>
                                <Badge variant={isError ? 'danger' : 'success'}>
                                  {isError ? t('uploads.statusError') : t('uploads.statusOk')}
                                </Badge>
                              </td>
                              <td
                                style={{
                                  ...tdStyle,
                                  color: isError ? 'var(--color-danger-500, #ef4444)' : 'var(--color-neutral-500)',
                                }}
                              >
                                {r.motivo || '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : (
              <>
                <CardHeader icon={History} title={t('uploads.importHistory')} count={imports?.length} />
                {isLoadingImports ? (
                  <div style={{ ...cardBodyStyle, gap: 'var(--space-2)' }}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Skeleton key={i} variant="rect" height="40px" />
                    ))}
                  </div>
                ) : (imports ?? []).length === 0 ? (
                  <EmptyState
                    icon={FileSpreadsheet}
                    title={t('uploads.importHistory')}
                    description={t('uploads.importHistoryEmpty')}
                  />
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={tableStyle} role="grid" aria-label="Defect import history">
                      <thead>
                        <tr>
                          <th style={thStyle}>{t('uploads.histFile')}</th>
                          <th style={thStyle}>{t('uploads.histUploadedBy')}</th>
                          <th style={{ ...thStyle, textAlign: 'center' }}>{t('uploads.histTotal')}</th>
                          <th style={{ ...thStyle, textAlign: 'center' }}>{t('uploads.histOk')}</th>
                          <th style={{ ...thStyle, textAlign: 'center' }}>{t('uploads.histErrors')}</th>
                          <th style={thStyle}>{t('uploads.histDate')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(imports ?? []).map((imp) => (
                          <tr
                            key={imp.id}
                            style={rowStyle}
                            {...rowHover}
                            onClick={() => setSelectedImportId(imp.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedImportId(imp.id);
                              }
                            }}
                            tabIndex={0}
                            role="row"
                            aria-label={`Import ${imp.fileName ?? imp.id}`}
                          >
                            <td style={{ ...tdStyle, fontWeight: 600, color: '#111827' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                                <FileSpreadsheet size={14} color="#5A8F5A" />
                                {imp.fileName || '—'}
                              </span>
                            </td>
                            <td style={tdStyle}>{imp.uploadedByName || '—'}</td>
                            <td style={{ ...tdStyle, textAlign: 'center' }}>
                              <span style={pillStyle}>{imp.total}</span>
                            </td>
                            <td style={{ ...tdStyle, textAlign: 'center' }}>
                              <span style={{ ...pillStyle, backgroundColor: 'rgba(90, 143, 90, 0.10)', color: '#3F6B3F' }}>
                                {imp.okCount}
                              </span>
                            </td>
                            <td style={{ ...tdStyle, textAlign: 'center' }}>
                              <span
                                style={
                                  imp.errorCount > 0
                                    ? { ...pillStyle, backgroundColor: 'rgba(239, 68, 68, 0.10)', color: '#B91C1C' }
                                    : pillStyle
                                }
                              >
                                {imp.errorCount}
                              </span>
                            </td>
                            <td style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                              {imp.createdAt ? new Date(imp.createdAt).toLocaleString() : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Tab 3 — Turbines (bulk import of turbines + blades via spreadsheet)
// ═══════════════════════════════════════════════════════════════════════════

function TurbinesTab() {
  const { t } = useLanguage();
  const toast = useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const importTurbines = useImportTurbines();

  // Import target: only the wind farm (turbines + blades come from the file).
  const [windFarmId, setWindFarmId] = useState('');
  const { data: windFarms } = useWindFarms();

  const handleImportClick = useCallback(() => {
    if (!windFarmId) {
      toast.warning(t('uploads.pickFarmFirst'));
      return;
    }
    fileInputRef.current?.click();
  }, [windFarmId, toast, t]);

  const handleFileSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (!windFarmId) {
        toast.warning(t('uploads.pickFarmFirst'));
        return;
      }

      try {
        const result = await importTurbines.mutateAsync({ file, windFarmId });
        if (result.failed === 0) {
          toast.success(
            t('uploads.turbinesImportSuccess').replace('{created}', String(result.created)),
          );
        } else {
          // Show the count AND the real reason of the first failure so the
          // user understands WHY (e.g. an RLS/role error) instead of just
          // seeing "X failed". result.errors[0] carries the Supabase message.
          const base = t('uploads.turbinesImportPartial')
            .replace('{created}', String(result.created))
            .replace('{failed}', String(result.failed));
          const reason = result.errors[0];
          toast.warning(reason ? `${base} — ${reason}` : base);
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t('uploads.turbinesImportFailed'));
      }
    },
    [importTurbines, toast, t, windFarmId],
  );

  const canImport = !!windFarmId && !importTurbines.isPending;

  return (
    <div style={tableContainerStyle}>
      <div style={twoColStyle}>
        <div style={sideColStyle}>
          <div style={cardStyle}>
            <CardHeader icon={Wind} title={t('uploads.turbinesImportTitle')} subtitle={t('uploads.turbinesImportHint')} />
            <div style={cardBodyStyle}>
              <StepField n={1} label={t('uploads.farm')} done={!!windFarmId}>
                <select
                  style={selectStyle}
                  value={windFarmId}
                  onChange={(e) => setWindFarmId(e.target.value)}
                  aria-label={t('uploads.selectFarm')}
                >
                  <option value="">{t('uploads.selectFarm')}</option>
                  {(windFarms ?? []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </StepField>

              <StepField n={2} label={t('uploads.importTurbines')}>
                <div style={{ ...dropZoneStyle, opacity: canImport ? 1 : 0.6 }}>
                  <span style={dropIconStyle}>
                    {importTurbines.isPending ? (
                      <Loader2 size={22} style={{ animation: 'spin 1s linear infinite' }} aria-hidden="true" />
                    ) : (
                      <UploadCloud size={22} aria-hidden="true" />
                    )}
                  </span>
                  <p style={hintStyle}>
                    {windFarmId ? t('uploads.turbinesImportHint') : t('uploads.pickFarmFirst')}
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={Upload}
                    onClick={handleImportClick}
                    disabled={!canImport}
                    loading={importTurbines.isPending}
                    title={t('uploads.turbinesImportHint')}
                    style={canImport ? primaryBtnStyle : undefined}
                  >
                    {t('uploads.selectXlsx')}
                  </Button>
                </div>
              </StepField>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx"
                onChange={handleFileSelected}
                style={{ display: 'none' }}
                aria-hidden="true"
              />

              {/* Download template — always enabled */}
              <Button
                variant="secondary"
                size="sm"
                icon={Download}
                onClick={() => void downloadTurbineTemplate()}
                title={t('uploads.downloadTemplateHint')}
              >
                {t('uploads.downloadTemplate')}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
