import { useState, useMemo, useCallback, useRef, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Upload, UploadCloud, Camera, Images } from 'lucide-react';
import { Button, Badge, Skeleton } from '@/components/atoms';
import { EmptyState } from '@/components/molecules';
import { useLanguage } from '@/components/design-system';
import { useToast } from '@/store/toastStore';
import { droneUploadService } from '@/services/drone-upload.service';
import { BLADE_FACE_LABELS } from '@/types';
import type { UploadRecord, BladeFace } from '@/types';
import { cardBodyStyle, cardStyle, dropIconStyle, dropZoneActiveStyle, dropZoneStyle, hintStyle, mainColStyle, optionChip, optionChipActive, pageIndicatorStyle, paginationStyle, pillStyle, primaryBtnStyle, rowHover, rowStyle, selectStyle, sideColStyle, tableContainerStyle, tableStyle, tdStyle, thStyle, twoColStyle } from './styles';
import { SYNC_STATE_BADGE_MAP, syncStateFor, type SyncState } from './shared';
import { CardHeader, StepField } from './Cards';

export interface PhotosTabProps {
  records: UploadRecord[];
  isLoading: boolean;
}

export function PhotosTab({ records, isLoading }: PhotosTabProps) {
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

export interface PhotoUploadPanelProps {
  records: UploadRecord[];
}

export function PhotoUploadPanel({ records }: PhotoUploadPanelProps) {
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
