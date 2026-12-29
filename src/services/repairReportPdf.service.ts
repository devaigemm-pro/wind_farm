import { jsPDF } from 'jspdf';
import { supabase } from '@/lib/supabase';
import { type RepairPdfContext, type RepairReportData } from './repair-report/types';
import { deriveStageDates, formatDateES } from './repair-report/shared';
import { getRepairDataCached, loadImageAsBase64, prefetchImages } from './repair-report/cache';
import { byReportOrder } from './repair-report/fetchData';
import { addFooters, warmCover, renderBladeDesignPage, renderBladeSection, renderCoverPage, renderDamageCategorizationPage, renderGeneralData, renderSignaturePage } from './repair-report/render';


// Public API kept stable for callers: these used to live in this file.
export { clearRepairReportCache } from './repair-report/cache';
export type { RepairReportData } from './repair-report/types';
// ─── Types ────────────────────────────────────────────────────────────────────


/**
 * Given a list of repair_ids, returns the set of ids that ALREADY have a
 * persisted report (type='repair') in the `report` table — used by the UI to
 * decide whether to show "Generate report" vs "Download report".
 * A row only counts when its storage_path is a real upload (not 'pending/').
 */
export async function getRepairsWithReport(repairIds: string[]): Promise<Set<string>> {
  const ids = [...new Set(repairIds.filter(Boolean))];
  if (ids.length === 0) return new Set();
  try {
    const { data } = await supabase
      .from('report')
      .select('reference_id, storage_path')
      .eq('type', 'repair')
      .in('reference_id', ids);
    const withReport = new Set<string>();
    for (const row of (data as { reference_id: string; storage_path: string | null }[]) ?? []) {
      if (row.storage_path && !row.storage_path.startsWith('pending/')) {
        withReport.add(row.reference_id);
      }
    }
    return withReport;
  } catch {
    return new Set();
  }
}

/**
 * Opens the PREVIOUSLY persisted repair report for a repair_id in a new tab,
 * without regenerating it. Resolves the most recent record's storage_path from
 * the `report` table and opens its public URL. Returns true when it opened a
 * report, false when none was available (so the caller can fall back).
 */
export async function downloadPersistedRepairReport(repairId: string): Promise<boolean> {
  if (!repairId) return false;
  try {
    const { data } = await supabase
      .from('report')
      .select('storage_path, generated_at')
      .eq('reference_id', repairId)
      .eq('type', 'repair')
      .order('generated_at', { ascending: false });
    const latest = ((data as { storage_path: string | null }[]) ?? []).find(
      (r) => !!r.storage_path && !r.storage_path.startsWith('pending/'),
    );
    if (!latest?.storage_path) return false;
    // The `reports` bucket is PRIVATE → use a signed URL instead of a public one.
    const { data: urlData } = await supabase.storage
      .from('reports')
      .createSignedUrl(latest.storage_path, 3600);
    if (urlData?.signedUrl) {
      window.open(urlData.signedUrl, '_blank');
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

// ─── Main Export ──────────────────────────────────────────────────────────────

/**
 * Generate and download the repair report PDF (HG Windtec format).
 * Uses jsPDF + autoTable following reportPdf.service.ts patterns.
 */
export async function generateAndDownloadRepairReport(
  data: RepairReportData,
): Promise<{ blob: Blob; repairId: string | null; filename: string }> {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !session) {
    throw new Error('Sesión expirada. Por favor inicie sesión nuevamente.');
  }

  // Warm static assets (cover, blade design) in parallel with the data load.
  const staticWarm = Promise.all([
    warmCover().catch(() => null),
    loadImageAsBase64(`${window.location.origin}/blade_design.png`),
  ]);

  const fullCtx = await getRepairDataCached(data.campaignId);

  // When a defectId is provided, scope the report to that SINGLE repair/defect
  // node. NOTE: the RepairWorkflow UI identifies each defect node by repair_id,
  // so `data.defectId` actually carries a repair_id. Filter the photos by
  // repairId, then keep only the defects those photos point to — this preserves
  // ALL stages + detail tables + photos of that defect (nothing is dropped).
  let ctx: RepairPdfContext = { ...fullCtx };
  if (data.defectId) {
    const scopedPhotos = fullCtx.photos.filter((p) => p.repairId === data.defectId);
    const scopedDefectIds = new Set(
      scopedPhotos.map((p) => p.defectId).filter((id): id is string => id != null),
    );
    ctx = {
      ...fullCtx,
      // Keep the defects referenced by the scoped photos (fallback: all if the
      // photos couldn't resolve a defect_id, so the block still renders).
      defects: scopedDefectIds.size > 0
        ? fullCtx.defects.filter((d) => scopedDefectIds.has(d.id))
        : fullCtx.defects,
      photos: scopedPhotos,
    };
  }

  // Resolve "Categoría de inicio/final", "Porcentaje de avance" and "Técnico(s) a
  // cargo" OVER THE FINAL SCOPED CONTEXT. These come from the `repair` row in
  // scope (repair.start_category / final_category / progress_percent /
  // assigned_technician_id). The scoped repair_id is data.defectId (which is a
  // repair_id) or, as a fallback, the first repairId present in the scoped photos.
  // When several repairs are in scope (full-campaign report), use the first repair
  // that has a non-null value for each field.
  const scopedRepairIds = [
    ...new Set(
      [data.defectId, ...ctx.photos.map((p) => p.repairId)].filter(
        (id): id is string => Boolean(id),
      ),
    ),
  ];
  for (const rid of scopedRepairIds) {
    const prog = ctx.repairProgressByRepairId[rid];
    if (!prog) continue;
    if (ctx.finalCategory == null && prog.finalCategory != null) ctx.finalCategory = prog.finalCategory;
    if (ctx.progressPercent == null && prog.progressPercent != null) ctx.progressPercent = prog.progressPercent;
    if (ctx.assignedTechnicianName == null && prog.assignedTechnicianName != null) {
      ctx.assignedTechnicianName = prog.assignedTechnicianName;
    }
    // "Color" (Datos del Aspa) = repair.blade_color, cached in the DB. It is
    // produced ONCE in the background on the repair screen (RepairWorkflow) via
    // in-browser OCR of the coating-method label; the report NEVER runs OCR, it
    // only reads this value. Use the first repair in scope that has it.
    if (ctx.bladeColor == null && prog.bladeColor != null) ctx.bladeColor = prog.bladeColor;
  }

  // "Fecha inicio" is derived from the photo of the 2nd distinct stage (by
  // stageOrder), falling back to the view's repair_started_at. "Fecha fin"
  // is NOT derived from photos: it must be repair.completed_at (set by the
  // technician app on "Finalizar reparación"), already in ctx.repairCompletedAt
  // from the view. When the repair isn't finished yet it stays null → N/A.
  const { startDate } = deriveStageDates(ctx.photos);
  ctx.repairStartedAt = startDate ?? ctx.repairStartedAt;

  // "Color" (Datos del Aspa) is already resolved above from repair.blade_color
  // (cached in the DB by the background OCR on the repair screen). The report
  // NEVER runs OCR — it only reads the cached value.

  // Download + compress every photo that will be drawn, in parallel (bounded),
  // instead of one-by-one while building each page.
  const renderedDefectIds = new Set(ctx.defects.map((d) => d.id));
  await Promise.all([
    staticWarm,
    prefetchImages(
      [...ctx.photos]
        .filter((p) => p.defectId != null && renderedDefectIds.has(p.defectId))
        .sort((a, b) => a.stageOrder - b.stageOrder || byReportOrder(a, b))
        .map((p) => p.url),
    ),
  ]);

  const doc = new jsPDF('p', 'mm', 'a4');

  // 1. Cover page (page 1): repairs.png hero + title + subtitles + CORE Insight logo.
  await renderCoverPage(doc, ctx);

  // 1b. General data + blade data + findings (page 2 onwards).
  const afterFindingsY = renderGeneralData(doc, ctx);

  // 1c. "Diseño de la pala" — drawn on the SAME page as "Hallazgos", below the
  //     findings text (small gap), then the "Categorización de Daños" table on
  //     its own page right after.
  //     Order: datos generales -> Hallazgos + Diseño de la pala -> Categorización de Daños.
  await renderBladeDesignPage(doc, afterFindingsY + 6);
  renderDamageCategorizationPage(doc);

  // 2. Per-blade sections. One block page per SELECTED photo, grouped by blade.
  //    Combine turbine blade positions with any defect blade positions (incl. 0
  //    when defect→inspection→blade couldn't be resolved) so no photos are lost.
  const bladePositions = [
    ...new Set([
      ...ctx.blades.map((b) => b.position),
      ...ctx.defects.map((d) => d.bladePosition),
    ]),
  ].sort((a, b) => a - b);

  for (const pos of bladePositions) {
    await renderBladeSection(doc, ctx, pos);
  }

  // 3. Signature + legal page
  renderSignaturePage(doc, ctx);

  // 4. Footers on all pages
  addFooters(doc, ctx.windFarmName);

  const dateStr = formatDateES(ctx.createdAt).replace(/\//g, '-');
  const filename = `Informe_Reparacion_${ctx.turbineName}_${dateStr}.pdf`.replace(/\s+/g, '_');

  // Capturar el blob UNA sola vez, ANTES de descargar (patrón de inspección,
  // ExportPanel.tsx). Sacar el blob del doc antes de cualquier mutación evita el
  // problema de obtenerlo tras doc.save() y permite reutilizarlo para persistir.
  const blob = doc.output('blob') as Blob;

  // Descargar inmediatamente desde el blob capturado (equivalente a doc.save,
  // sin mutar el doc antes de obtener el blob).
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);

  // NO persistimos aquí. Un IIFE/promise dentro de un service se trunca cuando
  // esta función retorna (no está anclado a ningún componente React montado).
  // Devolvemos el blob + repairId + filename para que el COMPONENTE montado
  // (RepairWorkflow) dispare la persistencia en un IIFE background — exactamente
  // como hace ExportPanel en inspección (el componente sigue montado mientras el
  // usuario está en la pantalla, así el upload+insert completan aunque tarden).
  const repairId = data.defectId ?? null;
  return { blob, repairId, filename };
}

/**
 * Upload the generated repair PDF to the `reports` storage bucket and upsert a
 * row in the `report` table (type='repair', reference_id=repairId). Before
 * inserting, it removes any previous repair report for the same repairId so
 * only the most recent one remains — mirroring the inspection flow.
 * Best-effort: any error is swallowed so the on-the-fly download is unaffected.
 */
export async function persistRepairReport(
  blob: Blob,
  repairId: string,
  filename: string,
): Promise<string | null> {
  try {
    // Remove previous repair report(s) for this repairId (storage + DB rows),
    // so only the most recent one remains.
    try {
      const { data: prevReports } = await supabase
        .from('report')
        .select('storage_path')
        .eq('reference_id', repairId)
        .eq('type', 'repair');

      const pathsToRemove = ((prevReports as { storage_path: string | null }[]) || [])
        .map((r) => r.storage_path)
        .filter((p): p is string => !!p && !p.startsWith('pending/'));

      if (pathsToRemove.length > 0) {
        await supabase.storage.from('reports').remove(pathsToRemove);
      }

      await supabase.from('report').delete().eq('reference_id', repairId).eq('type', 'repair');
    } catch {
      /* ignore cleanup errors */
    }

    const storagePath = `repair/${repairId}/${filename}`;
    let finalStoragePath: string | null = null;
    const { error: uploadError } = await supabase.storage
      .from('reports')
      .upload(storagePath, blob, { contentType: 'application/pdf', upsert: true });
    if (uploadError) {
      // Best-effort: the DB row is still inserted (with a pending/ path) so the
      // "Download report" button reappears. Log for diagnosis.
      console.error('[repairReport] persist upload failed:', uploadError);
    } else {
      finalStoragePath = storagePath;
    }

    // The `report` INSERT policy enforces `with check (generated_by = auth.uid())`.
    // Resolve the uid straight from the session so the RLS check passes.
    let generatedBy: string | null = null;
    try {
      const { data: authData } = await supabase.auth.getUser();
      generatedBy = authData?.user?.id ?? null;
    } catch (authErr) {
      console.error('[repairReport] getUser failed:', authErr);
    }

    const persistedPath = finalStoragePath || `pending/${repairId}/${filename}`;
    const { error: insertError } = await supabase.from('report').insert({
      reference_id: repairId,
      type: 'repair',
      generated_by: generatedBy,
      generated_at: new Date().toISOString(),
      filename,
      storage_path: persistedPath,
    });
    if (insertError) {
      console.error('[repairReport] persist insert failed:', insertError);
    }

    // Return the REAL storage path when the upload succeeded, or null when it
    // failed (so the caller can revert the optimistic "download" button).
    return finalStoragePath;
  } catch (err) {
    // Best-effort: persistence must never break the on-the-fly download, but we
    // log the failure instead of swallowing it silently.
    console.error('[repairReport] persist unexpected error:', err);
    return null;
  }
}
