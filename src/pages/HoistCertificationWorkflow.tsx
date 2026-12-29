import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Star,  X, Download, RotateCcw } from 'lucide-react';
import { ConfirmDialog } from '@/components/organisms/ConfirmDialog';
import { useLanguage } from '@/components/design-system';
import { useToast } from '@/store/toastStore';
import { useAuth } from '@/hooks/useAuth';
import { useHoistCampaignDetail, useHoistTree, useSetHoistPhotoSelected, useMoveHoistPhoto, useReorderHoistReportPhotos, useUpdateHoistStatus, useUploadHoistPhoto, useHoistParentId } from '@/hooks/useHoistCertification';
import { generateAndDownloadHoistCertificationReport } from '@/services/hoistCertificationReportPdf.service';
import { getHoistLabel } from '@/constants/hoist-certification-steps';
import { hoistTreeCompleteness } from '@/services/hoistCertification.service';
import type { HoistPhoto } from '@/services/hoistCertification.service';
import { C, page, header, embeddedPage, embeddedHeader, headerRow, backBtn, title, subtitle, hint, totalsLine, reportTextsWrap, headerActions, reopenBtn, statusChip, STATUS_CHIP, STATUS_KEY, reportBtn, stepsWrap, lightboxOverlay, lightboxImg, lightboxClose, lightboxCaption, lightboxStar, lightboxNav } from './HoistCertificationWorkflow.styles';
import { HoistCampaignIdContext, countPhotos, countSelected, stepItems } from './hoist-workflow/helpers';
import { StepSection } from './hoist-workflow/StepSection';
import { HoistDetailsPanel, ReportTextArea } from './hoist-workflow/HoistDetailsPanel';


export interface HoistCertificationWorkflowProps {
  /** Turbine campaign to show (default: the :campaignId route param). */
  campaignId?: string;
  /** Rendered inside the parent campaign page: no back button / page title. */
  embedded?: boolean;
}

export function HoistCertificationWorkflow({
  campaignId: campaignIdProp,
  embedded = false,
}: HoistCertificationWorkflowProps = {}) {
  const params = useParams();
  const campaignId = campaignIdProp ?? params.campaignId;
  const navigate = useNavigate();
  const { t, locale } = useLanguage();
  const toast = useToast();
  const { role } = useAuth();
  // client can view items + photos and generate/download reports, but cannot
  // select or move photos (read-only). RLS also blocks the write.
  const isClient = role === 'client';

  const { data: campaign, isLoading: campaignLoading } = useHoistCampaignDetail(campaignId);
  const { data: tree, isLoading: treeLoading } = useHoistTree(campaignId);
  const { data: parentId } = useHoistParentId(embedded ? undefined : campaignId);
  const setSelected = useSetHoistPhotoSelected(campaignId);
  const movePhoto = useMoveHoistPhoto(campaignId);
  const reorderReport = useReorderHoistReportPhotos(campaignId);
  const updateStatus = useUpdateHoistStatus(campaignId);
  const uploadPhoto = useUploadHoistPhoto(campaignId);
  const [confirmReopen, setConfirmReopen] = useState(false);

  // Lightbox holds the id of the photo being previewed (not a snapshot) so it
  // always reflects the fresh tree. Same as RepairWorkflow.
  const [lightboxPhotoId, setLightboxPhotoId] = useState<string | null>(null);
  const [pendingPhotoIds, setPendingPhotoIds] = useState<Set<string>>(new Set());
  const [downloading, setDownloading] = useState(false);

  const handleSelect = (photo: HoistPhoto, selected: boolean) => {
    if (isClient) return;
    if (photo.hoistSelected === selected) return;
    setPendingPhotoIds((prev) => new Set(prev).add(photo.id));
    setSelected.mutate(
      { photoId: photo.id, selected },
      {
        onSettled: () =>
          setPendingPhotoIds((prev) => {
            const next = new Set(prev);
            next.delete(photo.id);
            return next;
          }),
      },
    );
  };

  // Move a photo to another item (fixing a wrong-item upload).
  const handleMovePhoto = (
    photoId: string,
    originItemCode: string,
    targetItemId: string | null,
    targetItemCode: string,
  ) => {
    if (isClient) return;
    if (originItemCode === targetItemCode) return;
    setPendingPhotoIds((prev) => new Set(prev).add(photoId));
    movePhoto.mutate(
      { photoId, targetItemId, targetItemCode },
      {
        onSuccess: () => toast.success(t('hoist.movePhotoSuccess')),
        onError: (err) => toast.error((err as Error)?.message || t('hoist.movePhotoError')),
        onSettled: () =>
          setPendingPhotoIds((prev) => {
            const next = new Set(prev);
            next.delete(photoId);
            return next;
          }),
      },
    );
  };

  // Persist the dragged order of the photos selected for the report (inside an
  // item). Read-only for client. The optimistic update lives in the hook.
  const handleReorderSelected = (orderedIds: string[]) => {
    if (isClient) return;
    reorderReport.mutate(
      { orderedIds },
      { onError: (err) => toast.error((err as Error)?.message || t('hoist.reorderError')) },
    );
  };

  const handlePreview = (photo: HoistPhoto) => {
    if (photo.url) setLightboxPhotoId(photo.id);
  };

  // Upload one or more image files (dropped from the OS or picked via the
  // hidden input) into a SPECIFIC item. Read-only for the client (RLS also
  // blocks the write). Sequential, one toast per file, same as
  // RepairWorkflow.handleUploadPhotos.
  const handleUploadPhotos = async (
    files: File[],
    target: { itemId: string | null; itemCode: string },
  ): Promise<void> => {
    if (isClient || files.length === 0) return;
    for (const file of files) {
      try {
        await uploadPhoto.mutateAsync({ file, itemId: target.itemId, itemCode: target.itemCode });
        toast.success(t('hoist.uploadPhotoSuccess'));
      } catch (err) {
        toast.error((err as Error)?.message || t('hoist.uploadPhotoError'));
      }
    }
  };

  // Resolve the previewed photo and its same-item siblings from the LIVE tree,
  // ordered by captureOrder (same rule as RepairWorkflow's lightboxCtx).
  const lightboxCtx = useMemo(() => {
    if (!lightboxPhotoId || !tree) return null;
    for (const step of tree) {
      for (const item of stepItems(step)) {
        const match = item.photos.find((p) => p.id === lightboxPhotoId);
        if (match) {
          const siblings = item.photos
            .filter((p) => !!p.url)
            .slice()
            .sort((a, b) => a.captureOrder - b.captureOrder);
          const index = siblings.findIndex((p) => p.id === lightboxPhotoId);
          return { photo: match, siblings, index };
        }
      }
    }
    return null;
  }, [lightboxPhotoId, tree]);

  const lightbox = lightboxCtx?.photo ?? null;

  // Navigate to the previous/next photo of the same item (loops at the edges).
  const handleLightboxNav = (dir: -1 | 1) => {
    if (!lightboxCtx || lightboxCtx.siblings.length < 2) return;
    const n = lightboxCtx.siblings.length;
    const nextIdx = (lightboxCtx.index + dir + n) % n;
    setLightboxPhotoId(lightboxCtx.siblings[nextIdx]!.id);
  };

  // Keyboard: ←/→ navigate, Esc closes. Only while the lightbox is open.
  useEffect(() => {
    if (!lightboxCtx) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPhotoId(null);
      else if (e.key === 'ArrowLeft') handleLightboxNav(-1);
      else if (e.key === 'ArrowRight') handleLightboxNav(1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lightboxCtx]);

  // Reopen a FINISHED certification: back to 'hoist_in_progress' so the
  // technician sees it again in the mobile app. Only meaningful when the
  // certification is done; read-only for client.
  const isDone = campaign?.status === 'hoist_done';
  const canReopen = !isClient && isDone && !updateStatus.isPending;
  const handleReopen = () => {
    setConfirmReopen(false);
    updateStatus.mutate('hoist_in_progress', {
      onSuccess: () => toast.success(t('hoist.reopenSuccess')),
      onError: (err) => toast.error((err as Error)?.message || t('hoist.reopenError')),
    });
  };

  // Individual report only when every item has its data (brake: one is enough).
  const completeness = tree ? hoistTreeCompleteness(tree) : null;
  const reportReady = !!completeness?.complete;
  const handleGenerateReport = async () => {
    if (!campaignId || downloading) return;
    if (!completeness || !completeness.complete) {
      const names = (completeness?.missing ?? []).map((c) => getHoistLabel(c, locale));
      toast.error(
        `${t('hoist.reportIncompleteTitle')} (${completeness?.done ?? 0}/${completeness?.total ?? 0})` +
          (names.length ? `: ${names.slice(0, 6).join(', ')}${names.length > 6 ? '…' : ''}` : ''),
      );
      return;
    }
    setDownloading(true);
    try {
      await generateAndDownloadHoistCertificationReport({ campaignIds: [campaignId] });
    } catch (err) {
      toast.error((err as Error)?.message || t('hoist.pdfError'));
    } finally {
      setDownloading(false);
    }
  };

  if (campaignLoading) {
    return <div style={page}><p style={{ color: C.muted }}>{t('general.loading')}</p></div>;
  }

  const totalPhotos = tree ? countPhotos(tree) : 0;
  const selectedPhotos = tree ? countSelected(tree) : 0;

  return (
    <HoistCampaignIdContext.Provider value={campaignId}>
    <div style={embedded ? embeddedPage : page}>
      <div style={embedded ? embeddedHeader : header}>
        {!embedded && (
          <button
            style={backBtn}
            onClick={() => (parentId ? navigate(`/hoist-certification/campaign/${parentId}`) : navigate(-1))}
          >
            <ArrowLeft size={16} /> {parentId ? t('hoist.backToCampaign') : t('general.back')}
          </button>
        )}
        <div style={embedded ? { ...headerRow, justifyContent: 'flex-end' } : headerRow}>
          <div style={embedded ? { display: 'none' } : undefined}>
            <h1 style={title}>
              {t('hoist.workflowTitle')}
              {campaign?.status && (
                <span style={{ ...statusChip, ...(STATUS_CHIP[campaign.status] ?? {}) }}>
                  {t(STATUS_KEY[campaign.status] ?? 'hoist.statusOpen')}
                </span>
              )}
            </h1>
            <p style={subtitle}>
              {campaign?.turbineName ?? '—'}
              {campaign?.windFarmName ? ` · ${campaign.windFarmName}` : ''}
            </p>
          </div>
          <div style={headerActions}>
          {!isClient && (
            <button
              type="button"
              style={{
                ...reopenBtn,
                opacity: canReopen ? 1 : 0.5,
                cursor: canReopen ? 'pointer' : 'not-allowed',
              }}
              disabled={!canReopen}
              onClick={() => setConfirmReopen(true)}
              title={isDone ? t('hoist.reopenHint') : t('hoist.reopenOnlyDone')}
            >
              {updateStatus.isPending ? (
                <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
              ) : (
                <RotateCcw size={14} />
              )}
              {t('hoist.reopen')}
            </button>
          )}
          <span
            role="button"
            tabIndex={downloading ? -1 : 0}
            aria-disabled={downloading}
            style={{
              ...reportBtn,
              opacity: downloading || !reportReady ? 0.5 : 1,
              cursor: downloading || !reportReady ? 'not-allowed' : 'pointer',
            }}
            onClick={handleGenerateReport}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') handleGenerateReport();
            }}
            title={
              reportReady
                ? t('hoist.generateReport')
                : `${t('hoist.reportIncompleteTitle')} (${completeness?.done ?? 0}/${completeness?.total ?? 0})`
            }
          >
            {downloading ? (
              <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
            ) : (
              <Download size={14} />
            )}
            {t('hoist.generateReport')}
          </span>
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={confirmReopen}
        title={t('hoist.reopenTitle')}
        message={t('hoist.reopenMessage')}
        confirmLabel={t('hoist.reopen')}
        cancelLabel={t('button.cancel')}
        onConfirm={handleReopen}
        onCancel={() => setConfirmReopen(false)}
      />

      <p style={hint}>{t('hoist.workflowHint')}</p>
      {campaign && (
        <HoistDetailsPanel
          details={campaign.hoistDetails}
          anyFailed={!!tree && tree.some((st) => stepItems(st).some((it) => it.itemType === 'check' && it.passed === false))}
          readOnly={isClient}
          t={t}
        />
      )}
      {campaign && (
        <div style={reportTextsWrap}>
          <ReportTextArea
            field="report_comment"
            label={t('hoist.comment')}
            value={campaign.reportComment}
            readOnly={isClient}
            t={t}
          />
          <ReportTextArea
            field="report_recommendation"
            label={t('hoist.recommendation')}
            value={campaign.reportRecommendation}
            readOnly={isClient}
            t={t}
          />
        </div>
      )}

      {treeLoading ? (
        <p style={{ color: C.muted, padding: 24 }}>{t('general.loading')}</p>
      ) : !tree || tree.length === 0 ? (
        <p style={{ color: C.muted, padding: 24 }}>{t('hoist.noSteps')}</p>
      ) : (
        <>
          <p style={totalsLine}>
            {totalPhotos} {t('hoist.photos')} · {selectedPhotos} {t('hoist.selected')}
          </p>
          <div style={stepsWrap}>
            {tree.map((step) => (
              <StepSection
                key={step.stepCode}
                step={step}
                locale={locale}
                t={t}
                readOnly={isClient}
                pendingPhotoIds={pendingPhotoIds}
                onSelect={handleSelect}
                onMovePhoto={isClient ? undefined : handleMovePhoto}
                onUploadPhoto={isClient ? undefined : handleUploadPhotos}
                onReorderSelected={isClient ? undefined : handleReorderSelected}
                onPreview={handlePreview}
              />
            ))}
          </div>
        </>
      )}

      {/* Lightbox: enlarged photo preview */}
      {lightbox && lightboxCtx && (
        <div
          style={lightboxOverlay}
          onClick={() => setLightboxPhotoId(null)}
          role="dialog"
          aria-modal="true"
        >
          {/* Top-right controls: star (select for report) + close */}
          {!isClient && (
            <button
              style={{
                ...lightboxStar,
                background: lightbox.hoistSelected ? C.brand : 'rgba(255,255,255,0.15)',
                cursor: pendingPhotoIds.has(lightbox.id) ? 'progress' : 'pointer',
              }}
              onClick={(e) => {
                e.stopPropagation();
                handleSelect(lightbox, !lightbox.hoistSelected);
              }}
              aria-label={t('hoist.selectedForReport')}
              aria-pressed={lightbox.hoistSelected}
              title={t('hoist.selectedForReport')}
            >
              <Star size={20} color="#fff" fill={lightbox.hoistSelected ? '#fff' : 'none'} />
            </button>
          )}
          <button style={lightboxClose} onClick={() => setLightboxPhotoId(null)} aria-label={t('general.close')}>
            <X size={22} />
          </button>

          {/* Navigation arrows — only within the same item, ≥2 photos */}
          {lightboxCtx.siblings.length > 1 && (
            <>
              <button
                style={{ ...lightboxNav, left: 16 }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleLightboxNav(-1);
                }}
                aria-label={t('general.previous')}
              >
                <ChevronLeft size={28} />
              </button>
              <button
                style={{ ...lightboxNav, right: 16 }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleLightboxNav(1);
                }}
                aria-label={t('general.next')}
              >
                <ChevronRight size={28} />
              </button>
            </>
          )}

          <img
            src={lightbox.url}
            alt={lightbox.filename}
            style={lightboxImg}
            onClick={(e) => e.stopPropagation()}
          />
          <div style={lightboxCaption} onClick={(e) => e.stopPropagation()}>
            {lightbox.filename}
          </div>
        </div>
      )}
    </div>
    </HoistCampaignIdContext.Provider>
  );
}

// ─── Helpers ───────────────────────────────────────────────────────────────────
