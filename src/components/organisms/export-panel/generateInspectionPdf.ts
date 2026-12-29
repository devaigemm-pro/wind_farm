import { supabase } from '@/lib/supabase';
import { savePdfBlob } from '@/utils/pdfStorage';
import type { jsPDF as JsPDF } from 'jspdf';
import { PDF_COLORS } from './pdfDrawing';
import { texts } from './exportTexts';
import { svgToBase64Png } from './exportAssets';

/** jsPDF instance augmented by jspdf-autotable with the last-table position. */
type JsPDFWithAutoTable = JsPDF & { lastAutoTable?: { finalY: number } };

import type { ExportPanelProps } from '../ExportPanel';
import { type InspectionPdfContext, renderCover, renderToc, renderExecutiveSummary, renderDefectAnalysis, renderMethodology, renderInspectionDetails, renderTurbineInformation, renderResultsByBlade, renderDefectDetails } from './pdfPages';

export interface GenerateInspectionPdfParams
  extends Pick<
    ExportPanelProps,
    'inspectionId' | 'defects' | 'turbineName' | 'windFarmName' | 'blades' | 'bladeLength' | 'inspectionDate' | 'windFarmCoords' | 'windFarmId' | 'turbineId'
  > {
  language: 'en' | 'es';
  includeDetails: boolean;
  resolvedFilter: 'all' | 'resolved' | 'unresolved';
  selectedCategories: Set<number>;
  selectedTypes: Set<string>;
  pdfBlobUrl: string | null;
  setGenerateError: (v: string | null) => void;
  setIsGenerating: (v: boolean) => void;
  setLastGeneratedAt: (v: string | null) => void;
  setPdfBlobUrl: (v: string | null) => void;
  setPreviousReportPath: (v: string | null) => void;
}

/** Builds the inspection PDF, uploads it and updates the panel state through the setters. */
export async function generateInspectionPdf(params: GenerateInspectionPdfParams): Promise<void> {
  const { inspectionId, defects, turbineName, windFarmName, blades, bladeLength, inspectionDate, windFarmCoords, windFarmId, turbineId, language, includeDetails, resolvedFilter, selectedCategories, selectedTypes, pdfBlobUrl, setGenerateError, setIsGenerating, setLastGeneratedAt, setPdfBlobUrl, setPreviousReportPath } = params;
  setIsGenerating(true);
  setGenerateError(null);

  // Transition inspection stage to 'report' immediately.
  // NOTE: the real `report` record (with the uploaded PDF storage_path) is
  // inserted later in the background block once the file has been uploaded.
  // We intentionally do NOT insert a placeholder report here to avoid
  // duplicated rows in the `report` table.
  try {
    // Idempotent & self-correcting: always advance stage to 'report' explicitly.
    // Don't rely solely on the DB trigger — the guard (.neq) prevents redundant
    // writes and recovers any inspection left behind on an earlier stage.
    await supabase.from('inspection')
      .update({ stage: 'report' })
      .eq('id', inspectionId)
      .neq('stage', 'report');
  } catch (e) {
    console.error('[ExportPanel] stage update error:', e);
  }

  try {
    // Filter defects based on current selections
    let filtered = [...defects];
    if (resolvedFilter === 'resolved') filtered = filtered.filter((d) => d.resolved);
    if (resolvedFilter === 'unresolved') filtered = filtered.filter((d) => !d.resolved);
    filtered = filtered.filter((d) => selectedCategories.has(d.severity));
    filtered = filtered.filter((d) => selectedTypes.has(d.type));
    // Sort by blade (A→B→C) then by defect number (displayId)
    const bladeOrder: Record<string, number> = { A: 1, B: 2, C: 3 };
    filtered.sort((a, b) => {
      const ba = bladeOrder[a.blade] ?? 9;
      const bb = bladeOrder[b.blade] ?? 9;
      if (ba !== bb) return ba - bb;
      return Number(a.displayId || 0) - Number(b.displayId || 0);
    });

    const t = texts[language];
    const { jsPDF } = await import('jspdf');
    const autoTable = (await import('jspdf-autotable')).default;

    // Load blade SVG and convert to PNG once
    const bladeSvgText = await fetch('/blade.svg').then((r) => r.text()).catch(() => null);
    const bladePng = bladeSvgText ? await svgToBase64Png(bladeSvgText, 200, 940) : null;

    // App base URL for clickable links
    const appBaseUrl = 'https://wind-farm-eight.vercel.app';

    const doc = new jsPDF('p', 'mm', 'a4');
    const pageW = doc.internal.pageSize.getWidth(); // 210
    const pageH = doc.internal.pageSize.getHeight(); // 297
    const margin = 20;
    const contentW = pageW - margin * 2;
    const pageNum = 0;

    const now = new Date();
    const dateStr = inspectionDate
      ? new Date(inspectionDate).toLocaleDateString(language === 'es' ? 'es-CL' : 'en-US')
      : now.toLocaleDateString(language === 'es' ? 'es-CL' : 'en-US');
    const nowStr = now.toLocaleDateString(language === 'es' ? 'es-CL' : 'en-US');

    // Fetch inspection metadata (inspected_by) from DB
    let inspectedByName = 'Inspector';
    try {
      // `inspected_by` is not part of the generated `inspection` type, so this
      // query must bypass the typed client.
      const db = supabase;
      const { data: inspRow } = await db.from('inspection').select('inspected_by').eq('id', inspectionId).single();
      if (inspRow?.inspected_by) inspectedByName = inspRow.inspected_by;
    } catch { /* fallback to defaults */ }

    const bladeSerials: Record<string, string> = {};
    if (blades) {
      for (const b of blades) {
        bladeSerials[b.position] = b.serialNumber;
      }
    }
    const primarySerial = bladeSerials['A'] || 'N/A';

    // Helper: add header/footer to internal pages
    const addHeaderFooter = (pg: number) => {
      // Header
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...PDF_COLORS.mutedText);
      const headerText = `${windFarmName} - ${turbineName}`;
      doc.text(headerText, pageW / 2, 12, { align: 'center' });
      doc.setFontSize(8);
      doc.text(dateStr, pageW / 2, 17, { align: 'center' });
      // Footer
      doc.setDrawColor(...PDF_COLORS.border);
      doc.line(margin, pageH - 16, pageW - margin, pageH - 16);
      doc.setFontSize(8);
      doc.setTextColor(...PDF_COLORS.mutedText);
      doc.text(windFarmName, margin, pageH - 10);
      doc.text(`${pg}`, pageW / 2, pageH - 10, { align: 'center' });
      doc.text('CORE Insight', pageW - margin, pageH - 10, { align: 'right' });
    };


    const sectionTitle = (title: string, y: number): number => {
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...PDF_COLORS.titleBlue);
      doc.text(title, margin, y);
      return y + 8;
    };

    const subTitle = (title: string, y: number): number => {
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...PDF_COLORS.titleBlue);
      doc.text(title, margin, y);
      return y + 7;
    };

    const pdf: InspectionPdfContext = {
      inspectionId, defects, turbineName, windFarmName, blades, bladeLength, inspectionDate, windFarmCoords, windFarmId, turbineId, language, includeDetails, resolvedFilter, selectedCategories, selectedTypes, pdfBlobUrl, setGenerateError, setIsGenerating, setLastGeneratedAt, setPdfBlobUrl, setPreviousReportPath, filtered, bladeOrder, t, autoTable, bladeSvgText, bladePng, appBaseUrl, doc, pageW, pageH, margin, contentW, now, dateStr, nowStr, inspectedByName, bladeSerials, primarySerial, addHeaderFooter, sectionTitle, subTitle,
      y: 0,
      pageNum,
      bladeLetters: ['A', 'B', 'C'],
      newPage: () => {
        doc.addPage();
        pdf.pageNum++;
        addHeaderFooter(pdf.pageNum);
      },
    };
    await renderCover(pdf);
    await renderToc(pdf);
    await renderExecutiveSummary(pdf);
    await renderDefectAnalysis(pdf);
    await renderMethodology(pdf);
    await renderInspectionDetails(pdf);
    await renderTurbineInformation(pdf);
    await renderResultsByBlade(pdf);
    await renderDefectDetails(pdf);

    // Generate blob URL for download
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    setPdfBlobUrl(url);
    setLastGeneratedAt(new Date().toLocaleString());
    setIsGenerating(false);

    // Background operations (don't block UI)
    (async () => {
      try { await savePdfBlob(inspectionId, blob); } catch { /* ignore */ }
      try {
        await supabase.from('inspection')
          .update({ stage: 'report' })
          .eq('id', inspectionId)
          .neq('stage', 'report');

        const { data: userData } = await supabase.auth.getUser();
        const userId = userData.user?.id;
        if (userId) {
          // Remove any previous report(s) for this inspection so only the
          // most recent one remains (both storage PDFs and DB records).
          try {
            const { data: prevReports } = await supabase
              .from('report')
              .select('storage_path')
              .eq('reference_id', inspectionId);

            const pathsToRemove = (prevReports || [])
              .map((r) => r.storage_path)
              .filter((p): p is string => !!p && !p.startsWith('pending/'));

            if (pathsToRemove.length > 0) {
              await supabase.storage.from('reports').remove(pathsToRemove);
            }

            await supabase
              .from('report')
              .delete()
              .eq('reference_id', inspectionId);
          } catch { /* ignore cleanup errors */ }

          const filename = `Inspection_${windFarmName}_${turbineName}_${Date.now()}.pdf`;
          const storagePath = `${inspectionId}/${filename}`;

          let finalStoragePath: string | null = null;
          const { error: uploadError } = await supabase.storage
            .from('reports')
            .upload(storagePath, blob, { contentType: 'application/pdf', upsert: false });
          if (!uploadError) {
            finalStoragePath = storagePath;
            // Reflect the freshly persisted report so the download button
            // survives beyond the current blob (e.g. after a reload).
            setPreviousReportPath(storagePath);
          }

          await supabase.from('report').insert({
            reference_id: inspectionId,
            type: 'inspection',
            generated_by: userId,
            generated_at: new Date().toISOString(),
            filename,
            storage_path: finalStoragePath || `pending/${inspectionId}/${filename}`,
          });
        }
      } catch { /* silent */ }
    })();
  } catch (err: unknown) {
    setGenerateError(err instanceof Error ? err.message : 'Failed to generate PDF');
    setIsGenerating(false);
  }
}
