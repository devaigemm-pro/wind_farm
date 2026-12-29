import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, Download, Loader2, Star,  X } from 'lucide-react';
import { useLanguage } from '@/components/design-system';
import { useToast } from '@/store/toastStore';
import { useAuth } from '@/hooks/useAuth';
import { useAnnotationTypes } from '@/hooks/useAnnotationTypes';
import { useRepairCampaignDetail, useRepairTree, useSetPhotoSelected, useMovePhotoToStage, useReorderReportPhotos, useUploadRepairPhoto, useDeleteRepairDefect, useUpdateDefectFields, useUpdateRepairProgress, useUpdateBladeColor, useReopenDefect, useCompleteDefect, useMarkDefectNotRepaired, useTechnicians } from '@/hooks/useRepair';
import { parseCoatingMethod } from '@/utils/coatingMethod';
import { generateAndDownloadRepairReport, getRepairsWithReport, downloadPersistedRepairReport, persistRepairReport, clearRepairReportCache } from '@/services/repairReportPdf.service';
import { downloadRepairCategoryHistoryPdf } from '@/services/repairCategoryHistoryPdf.service';
import type { RepairDefectNode, RepairPhoto } from '@/services/repair.service';
import { C, page, header, headerRow, backBtn, title, subtitle, hint, defectsWrap,  lightboxOverlay, lightboxImg, lightboxClose, lightboxCaption, lightboxStar, lightboxNav } from './RepairWorkflow.styles';
import { formatDefectType, groupDefectsByBlade } from './repair-workflow/helpers';
import { BladeGroupSection } from './repair-workflow/BladeGroupSection';


export function RepairWorkflow() {
  const { campaignId } = useParams();
  const navigate = useNavigate();
  const { t, locale } = useLanguage();
  // Report data is cached while the user stays on this screen (generating a
  // second report doesn't re-query the campaign). Start fresh on every visit,
  // and drop the cache after ANY successful edit on the page (categories,
  // technician, %, lock, photo selection/order/move/upload, defect fields...)
  // so a report never shows stale data.
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!campaignId) return;
    clearRepairReportCache(campaignId);
    return queryClient.getMutationCache().subscribe((event) => {
      if (event.type === 'updated' && event.mutation.state.status === 'success') {
        clearRepairReportCache(campaignId);
      }
    });
  }, [campaignId, queryClient]);
  const toast = useToast();
  const { role } = useAuth();
  // client can view photos and generate/download reports, but cannot select
  // or move photos (read-only selection). RLS also blocks the write.
  const isClient = role === 'client';

  const { data: campaign, isLoading: campaignLoading } = useRepairCampaignDetail(campaignId);
  const { data: tree, isLoading: treeLoading } = useRepairTree(campaignId);
  // Full list of annotation type names (~20) — matches the Excel importer and
  // the annotations. The defect_type_check constraint now accepts all of them.
  const { data: annotationTypes = [] } = useAnnotationTypes();
  const typeOptions = annotationTypes.map((at) => at.name);
  const setSelected = useSetPhotoSelected(campaignId);
  const movePhoto = useMovePhotoToStage(campaignId);
  const reorderReport = useReorderReportPhotos(campaignId);
  const uploadPhoto = useUploadRepairPhoto(campaignId);
  const deleteDefect = useDeleteRepairDefect(campaignId);
  const updateDefectFields = useUpdateDefectFields(campaignId);
  const updateRepairProgress = useUpdateRepairProgress(campaignId);
  const updateBladeColor = useUpdateBladeColor(campaignId);
  const reopenDefect = useReopenDefect(campaignId);
  const completeDefect = useCompleteDefect(campaignId);
  const markNotRepaired = useMarkDefectNotRepaired(campaignId);
  const { data: technicians = [] } = useTechnicians();

  // defectId currently being generated (null = none). Scopes the spinner to
  // the specific defect card whose report is being generated.
  const [downloadingDefectId, setDownloadingDefectId] = useState<string | null>(null);
  // Lightbox holds the id of the photo being previewed (not a snapshot) so it
  // always reflects the fresh tree — selection toggles update the star icon and
  // left/right navigation reads the live sibling list.
  const [lightboxPhotoId, setLightboxPhotoId] = useState<string | null>(null);
  // Photo ids whose selection mutation is in flight → drives a per-photo spinner.
  // A Set handles several rapid clicks across different photos concurrently.
  const [pendingPhotoIds, setPendingPhotoIds] = useState<Set<string>>(new Set());
  // repair_ids that already have a persisted report (type='repair') in the DB.
  // Drives whether each defect shows "Download report" vs "Generate report".
  const [repairsWithReport, setRepairsWithReport] = useState<Set<string>>(new Set());

  // Whenever the tree loads/changes, refresh which repairs already have a report.
  useEffect(() => {
    if (!tree || tree.length === 0) {
      setRepairsWithReport(new Set());
      return;
    }
    let cancelled = false;
    const repairIds = tree
      .map((n) => n.repairId)
      .filter((id): id is string => Boolean(id));
    (async () => {
      const withReport = await getRepairsWithReport(repairIds);
      if (!cancelled) setRepairsWithReport(withReport);
    })();
    return () => { cancelled = true; };
  }, [tree]);

  // ── Coating method ("Color") — background OCR, ONCE per repair ──────────────
  // When the tree is loaded, resolve repair.blade_color for every repair that
  // doesn't have it yet, by running tesseract.js IN THE BROWSER (it has Web
  // Workers) against the FIRST-stage / FIRST-image photo. The result is cached
  // in the DB (repair.blade_color); the PDF report only READS it, never runs
  // OCR. This is fully decoupled from report generation and non-blocking:
  //   - runs in a background async loop (sequential, one repair at a time)
  //   - a ref-backed Set prevents re-dispatching the same repair in this mount
  //   - tesseract.js is imported DYNAMICALLY so it stays out of the initial bundle
  //   - wrapped in try/catch: a failure leaves blade_color null (retried later)
  //   - skipped entirely for client users (read-only; RLS would block the write)
  const ocrProcessedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (isClient || !tree || tree.length === 0) return;

    // Candidate repairs: have a repairId, no blade_color yet, and a resolvable
    // first-stage/first-image photo URL.
    const pickFirstPhotoUrl = (node: RepairDefectNode): string | null => {
      const stagesWithPhotos = node.stages.filter((s) => s.photos.some((p) => !!p.url));
      if (stagesWithPhotos.length === 0) return null;
      // First stage = lowest sortOrder; image 1 = lowest captureOrder.
      const firstStage = stagesWithPhotos
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder)[0]!;
      const firstPhoto = firstStage.photos
        .filter((p) => !!p.url)
        .slice()
        .sort((a, b) => a.captureOrder - b.captureOrder)[0];
      return firstPhoto?.url ?? null;
    };

    const candidates = tree
      .map((node) => {
        const repairId = node.repairId;
        if (!repairId) return null;
        if (node.bladeColor && node.bladeColor.trim()) return null; // already resolved
        if (ocrProcessedRef.current.has(repairId)) return null; // already attempted this mount
        const url = pickFirstPhotoUrl(node);
        if (!url) return null;
        return { repairId, url };
      })
      .filter((c): c is { repairId: string; url: string } => c != null);

    if (candidates.length === 0) return;

    let cancelled = false;
    (async () => {
      // Dynamic import so tesseract.js never inflates the initial bundle.
      // tesseract.js uses `export = Tesseract` (CJS), so under bundler module
      // resolution the namespace is surfaced on `.default` with a plain
      // namespace fallback.
      const mod = await import('tesseract.js');
      const Tesseract = (mod as unknown as { default?: typeof import('tesseract.js') }).default ?? mod;
      for (const { repairId, url } of candidates) {
        if (cancelled) return;
        // Mark as attempted up-front so a refetch mid-loop doesn't re-dispatch it.
        ocrProcessedRef.current.add(repairId);
        try {
          const result = await Tesseract.recognize(url, 'eng');
          const value = parseCoatingMethod(result?.data?.text ?? '');
          if (value && !cancelled) {
            // Persist + invalidate the tree so the report reads the cached value.
            await updateBladeColor.mutateAsync({ repairId, color: value });
          }
        } catch {
          // Leave blade_color null; a later visit (fresh mount) will retry.
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // Re-run when the tree changes (e.g. after invalidation): the ref prevents
    // reprocessing repairs already attempted, and resolved ones are filtered out.
  }, [tree, isClient, updateBladeColor]);

  const handleSelect = (photo: RepairPhoto, selected: boolean) => {
    // client is read-only for selection.
    if (isClient) return;
    if (photo.repairSelected === selected) return;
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

  // Move a photo to another stage of the same defect (fixing a wrong-stage
  // upload). Read-only for client (RLS also blocks the write). Reuses the
  // per-photo pending spinner so the card shows progress while the move saves.
  const handleMovePhoto = (photo: RepairPhoto, targetStageId: string, targetStageCode: string) => {
    if (isClient) return;
    if (!targetStageId || photo.repairStageId === targetStageId) return;
    setPendingPhotoIds((prev) => new Set(prev).add(photo.id));
    movePhoto.mutate(
      { photoId: photo.id, targetStageId, targetStageCode },
      {
        onSuccess: () => toast.success(t('repair.movePhotoSuccess')),
        onError: (err) => toast.error((err as Error)?.message || t('repair.movePhotoError')),
        onSettled: () =>
          setPendingPhotoIds((prev) => {
            const next = new Set(prev);
            next.delete(photo.id);
            return next;
          }),
      },
    );
  };

  // Persist the dragged order of the photos selected for the report (inside a
  // stage). Read-only for client. The optimistic update lives in the hook.
  const handleReorderSelected = (orderedIds: string[]) => {
    if (isClient) return;
    reorderReport.mutate(
      { orderedIds },
      { onError: (err) => toast.error((err as Error)?.message || t('repair.reorderError')) },
    );
  };

  const handlePreview = (photo: RepairPhoto) => {
    if (photo.url) setLightboxPhotoId(photo.id);
  };

  // Upload one or more image files (dropped from the OS or picked via the
  // hidden input) into a SPECIFIC repair stage. Read-only for the client (RLS
  // also blocks the write). Each file is uploaded sequentially so a single
  // failure is reported without aborting the rest; the stage re-renders once
  // the tree invalidation lands. Returns a promise so the StageRow can show a
  // per-stage uploading spinner while it runs.
  const handleUploadPhotos = async (
    files: File[],
    target: { repairId: string; repairStageId: string; stageCode: string },
  ): Promise<void> => {
    if (isClient || files.length === 0) return;
    for (const file of files) {
      try {
        await uploadPhoto.mutateAsync({
          file,
          repairId: target.repairId,
          repairStageId: target.repairStageId,
          stageCode: target.stageCode,
        });
        toast.success(t('repair.uploadPhotoSuccess'));
      } catch (err) {
        toast.error((err as Error)?.message || t('repair.uploadPhotoError'));
      }
    }
  };

  // Resolve the previewed photo and its same-stage siblings from the LIVE tree,
  // so the lightbox reflects selection toggles and can navigate within the stage.
  // Siblings are the photos of the stage the opened photo belongs to (matched by
  // repairStageId), ordered by captureOrder — the same order shown in the grid.
  const lightboxCtx = useMemo(() => {
    if (!lightboxPhotoId || !tree) return null;
    for (const node of tree) {
      for (const stage of node.stages) {
        const match = stage.photos.find((p) => p.id === lightboxPhotoId);
        if (match) {
          const siblings = stage.photos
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

  // Navigate to the previous/next photo of the same stage (loops at the edges).
  const handleLightboxNav = (dir: -1 | 1) => {
    if (!lightboxCtx || lightboxCtx.siblings.length < 2) return;
    const n = lightboxCtx.siblings.length;
    const nextIdx = (lightboxCtx.index + dir + n) % n;
    setLightboxPhotoId(lightboxCtx.siblings[nextIdx]!.id);
  };

  // Generate a PDF report scoped to a SINGLE repair. The PDF service scopes by
  // repair_id (RepairReportData.defectId carries the repair_id), so we pass the
  // node's repairId — not the (now real) defect_id.
  const handleGenerateDefectPdf = async (repairId: string) => {
    if (!campaignId || !repairId) return;
    setDownloadingDefectId(repairId);
    try {
      // 1. Generar + descargar el PDF (el service ya NO persiste, solo devuelve
      //    el blob). Réplica exacta del patrón de inspección (ExportPanel).
      const { blob, filename } = await generateAndDownloadRepairReport({
        campaignId,
        defectId: repairId,
      });
      // 2. Apagar el spinner DE INMEDIATO tras generar+descargar (igual que
      //    inspección) — NO esperamos a la persistencia.
      setDownloadingDefectId(null);
      // 3. Optimista: mostrar el botón "Download report" ya.
      setRepairsWithReport((prev) => new Set(prev).add(repairId));
      // 4. Persistencia en IIFE background SIN await, anclada a ESTE componente
      //    montado (RepairWorkflow sigue montado mientras el usuario está en
      //    /repairs/:campaignId, así el upload+insert completan aunque tarden).
      (async () => {
        try {
          const storagePath = await persistRepairReport(blob, repairId, filename);
          if (!storagePath || storagePath.startsWith('pending/')) {
            // Si el upload falló, revertir el optimismo para no mostrar un botón
            // de descarga que no descargaría nada real.
            setRepairsWithReport((prev) => {
              const n = new Set(prev);
              n.delete(repairId);
              return n;
            });
          }
        } catch {
          /* silent */
        }
      })();
    } catch (err) {
      toast.error((err as Error)?.message || t('repair.pdfError'));
      setDownloadingDefectId(null);
    }
  };

  // Download a PREVIOUSLY generated report from storage, without regenerating.
  // Falls back to regenerating if the persisted file could not be resolved.
  const handleDownloadDefectPdf = async (repairId: string) => {
    if (!campaignId || !repairId) return;
    setDownloadingDefectId(repairId);
    try {
      const opened = await downloadPersistedRepairReport(repairId);
      if (opened) {
        setDownloadingDefectId(null);
        return;
      }
      // Fallback: no había archivo persistido → regenerar (mismo patrón que
      // handleGenerateDefectPdf: generar + descargar, spinner off, persistir en
      // IIFE background sin await).
      const { blob, filename } = await generateAndDownloadRepairReport({
        campaignId,
        defectId: repairId,
      });
      setDownloadingDefectId(null);
      setRepairsWithReport((prev) => new Set(prev).add(repairId));
      (async () => {
        try {
          const storagePath = await persistRepairReport(blob, repairId, filename);
          if (!storagePath || storagePath.startsWith('pending/')) {
            setRepairsWithReport((prev) => {
              const n = new Set(prev);
              n.delete(repairId);
              return n;
            });
          }
        } catch {
          /* silent */
        }
      })();
    } catch (err) {
      toast.error((err as Error)?.message || t('repair.pdfError'));
      setDownloadingDefectId(null);
    }
  };

  // Permanently delete a defect from the campaign (whole work_order chain).
  const handleDeleteDefect = (node: RepairDefectNode) => {
    if (isClient) return;
    if (!window.confirm(t('repair.deleteDefectConfirm'))) return;
    deleteDefect.mutate(
      {
        workOrderId: node.workOrderId,
        repairId: node.repairId,
        defectId: node.defect.id,
      },
      {
        onSuccess: () => toast.success(t('repair.deleteDefectSuccess')),
        onError: (err) =>
          toast.error((err as Error)?.message || t('repair.deleteDefectError')),
      },
    );
  };

  // Reopen a FINISHED defect (repair.status 'completed' → 'in_progress'). As a
  // consequence the service resumes the campaign if it was repair_done. Returns
  // a promise so the button can show a spinner while saving.
  const handleReopenDefect = (repairId: string) =>
    new Promise<void>((resolve, reject) => {
      reopenDefect.mutate(repairId, {
        onSuccess: () => {
          toast.success(t('repair.reopenDefectSuccess'));
          resolve();
        },
        onError: (err) => {
          toast.error((err as Error)?.message || t('repair.reopenDefectError'));
          reject(err);
        },
      });
    });

  // Mark a defect as FINISHED (repair.status 'in_progress' → 'completed') = lock it.
  const handleCompleteDefect = (repairId: string) =>
    new Promise<void>((resolve, reject) => {
      completeDefect.mutate(repairId, {
        onSuccess: () => {
          toast.success(t('repair.completeDefectSuccess'));
          resolve();
        },
        onError: (err) => {
          toast.error((err as Error)?.message || t('repair.completeDefectError'));
          reject(err);
        },
      });
    });
  // Report a defect as NOT repaired (red lock): repair.status 'not_repaired'.
  const handleNotRepairedDefect = (repairId: string) =>
    new Promise<void>((resolve, reject) => {
      markNotRepaired.mutate(repairId, {
        onSuccess: () => {
          toast.success(t('repair.markNotRepairedSuccess'));
          resolve();
        },
        onError: (err) => {
          toast.error((err as Error)?.message || t('repair.markNotRepairedError'));
          reject(err);
        },
      });
    });
  // Persist the three editable defect fields (type, defect_number,
  // defect_identifier) with a DIRECT update — the manual number is NOT
  // recomputed. Returns a promise so the card can await + exit edit mode.
  const handleSaveDefectFields = (
    defectId: string,
    fields: { type: string; defectNumber: string; defectIdentifier: string },
  ) =>
    new Promise<void>((resolve, reject) => {
      updateDefectFields.mutate(
        {
          defectId,
          type: fields.type,
          defectNumber: fields.defectNumber.trim() || null,
          defectIdentifier: fields.defectIdentifier.trim() || null,
        },
        {
          onSuccess: () => {
            toast.success(t('repair.editSuccess'));
            resolve();
          },
          onError: (err) => {
            toast.error((err as Error)?.message || t('repair.editError'));
            reject(err);
          },
        },
      );
    });

  // Persist ONLY the defect's severity (= the "Start category") with a DIRECT
  // update on the `defect` table, without touching the other defect fields
  // (type/number/identifier). Severity belongs to the DEFECT, not the repair
  // row, so this goes through updateDefectFields (NOT onSaveProgress).
  const handleSaveDefectSeverity = (defectId: string, severity: number | null) =>
    new Promise<void>((resolve, reject) => {
      updateDefectFields.mutate(
        { defectId, severity },
        {
          onSuccess: () => {
            toast.success(t('repair.editSuccess'));
            resolve();
          },
          onError: (err) => {
            toast.error((err as Error)?.message || t('repair.editError'));
            reject(err);
          },
        },
      );
    });

  // Persist a single repair progress field (start/final category, assigned
  // technician, or progress %) with a DIRECT update on the repair row. Fired
  // immediately on change (combobox) or on blur/debounce (progress %).
  const handleSaveProgress = (
    repairId: string,
    fields: {
      startCategory?: number | null;
      finalCategory?: number | null;
      assignedTechnicianId?: string | null;
      progressPercent?: number | null;
    },
  ) =>
    new Promise<void>((resolve, reject) => {
      updateRepairProgress.mutate(
        { repairId, ...fields },
        {
          onSuccess: () => {
            toast.success(t('repair.editSuccess'));
            resolve();
          },
          onError: (err) => {
            toast.error((err as Error)?.message || t('repair.editError'));
            reject(err);
          },
        },
      );
    });

  const [exporting, setExporting] = useState(false);
  const handleExportHistory = async () => {
    if (!campaign?.windFarmId) return;
    setExporting(true);
    try {
      await downloadRepairCategoryHistoryPdf({
        windFarmId: campaign.windFarmId,
        windFarmName: campaign.windFarmName ?? null,
        formatType: (type) => formatDefectType(type, locale),
      });
    } catch (err) {
      toast.error((err as Error)?.message || t('repair.exportHistoryError'));
    } finally {
      setExporting(false);
    }
  };
  if (campaignLoading) {
    return <div style={page}><p style={{ color: C.muted }}>{t('general.loading')}</p></div>;
  }

  return (
    <div style={page}>
      <div style={header}>
        <button style={backBtn} onClick={() => navigate(-1)}>
          <ArrowLeft size={16} /> {t('general.back')}
        </button>
        <div style={{ ...headerRow, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h1 style={title}>{t('repair.workflowTitle')}</h1>
            <p style={subtitle}>
              {campaign?.turbineName ?? '—'}
              {campaign?.windFarmName ? ` · ${campaign.windFarmName}` : ''}
            </p>
          </div>
          <button
            style={backBtn}
            onClick={handleExportHistory}
            disabled={exporting || treeLoading || !campaign?.windFarmId}
          >
            {exporting ? (
              <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
            ) : (
              <Download size={16} />
            )}{' '}
            {t('repair.exportHistory')}
          </button>
        </div>
      </div>

      <p style={hint}>{t('repair.workflowHint')}</p>

      {treeLoading ? (
        <p style={{ color: C.muted, padding: 24 }}>{t('general.loading')}</p>
      ) : !tree || tree.length === 0 ? (
        <p style={{ color: C.muted, padding: 24 }}>{t('repair.noDefects')}</p>
      ) : (
        <div style={defectsWrap}>
          {groupDefectsByBlade(tree).map((group) => (
            <BladeGroupSection
              key={group.position}
              group={group}
              locale={locale}
              t={t}
              readOnly={isClient}
              pendingPhotoIds={pendingPhotoIds}
              onSelect={handleSelect}
              onMovePhoto={isClient ? undefined : handleMovePhoto}
              onUploadPhoto={isClient ? undefined : handleUploadPhotos}
              onReorderSelected={isClient ? undefined : handleReorderSelected}
              onPreview={handlePreview}
              onGenerateReport={handleGenerateDefectPdf}
              onDownloadReport={handleDownloadDefectPdf}
              repairsWithReport={repairsWithReport}
              onDelete={isClient ? undefined : handleDeleteDefect}
              onReopenDefect={isClient ? undefined : handleReopenDefect}
              onCompleteDefect={isClient ? undefined : handleCompleteDefect}
              onNotRepairedDefect={isClient ? undefined : handleNotRepairedDefect}
              downloadingDefectId={downloadingDefectId}
              onSaveDefectFields={isClient ? undefined : handleSaveDefectFields}
              onSaveDefectSeverity={isClient ? undefined : handleSaveDefectSeverity}
              typeOptions={typeOptions}
              technicians={technicians}
              onSaveProgress={isClient ? undefined : handleSaveProgress}
            />
          ))}
        </div>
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
                background: lightbox.repairSelected ? C.brand : 'rgba(255,255,255,0.15)',
                cursor: pendingPhotoIds.has(lightbox.id) ? 'progress' : 'pointer',
              }}
              onClick={(e) => {
                e.stopPropagation();
                handleSelect(lightbox, !lightbox.repairSelected);
              }}
              aria-label={t('repair.selectedForReport')}
              aria-pressed={lightbox.repairSelected}
              title={t('repair.selectedForReport')}
            >
              <Star
                size={20}
                color="#fff"
                fill={lightbox.repairSelected ? '#fff' : 'none'}
              />
            </button>
          )}
          <button style={lightboxClose} onClick={() => setLightboxPhotoId(null)} aria-label={t('general.close')}>
            <X size={22} />
          </button>

          {/* Navigation arrows — only within the same stage, ≥2 photos */}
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
  );
}

// ─── Blade group (collapsible) ─────────────────────────────────────────────────
