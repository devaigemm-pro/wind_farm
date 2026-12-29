import { useState, useMemo, useEffect } from 'react';
import { FileDown, Download, ChevronDown, ChevronUp } from 'lucide-react';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { savePdfBlob, getPdfBlob } from '@/utils/pdfStorage';
import { fullName } from '@/utils/fullName';
import { runPool } from '@/services/pdfImageSession';
import type { ResultsDefect } from '@/types';
import type { jsPDF as JsPDF } from 'jspdf';
import { PDF_COLORS, catColor, drawBladeDiagram, drawDonutChart, drawMapPlaceholder } from './export-panel/pdfDrawing';
import { texts } from './export-panel/exportTexts';
import { svgToBase64Png, renderLogoPng, generateXLSX, type ImageWithDims, loadImageAsBase64 } from './export-panel/exportAssets';
import { panelStyle, panelTitleStyle, fieldRowStyle, fieldLabelStyle, selectStyle, switchRowStyle, switchTrackStyle, switchThumbStyle, switchLabelStyle, accordionStyle, accordionHeaderStyle, accordionTitleStyle, accordionContentStyle, buttonGroupStyle, groupBtnStyle, groupBtnActiveStyle, categoryRowStyle, categoryLabelStyle, categoryCountStyle, checkboxStyle, typeGridStyle, typeLabelStyle, typeTextStyle, sectionDividerStyle, sectionDividerTextStyle, actionRowStyle, generatePdfBtnStyle, downloadPdfBtnStyle, downloadCsvBtnStyle, reportInfoStyle, csvNoteStyle, errorStyle } from './export-panel/exportPanelStyles';

/** jsPDF instance augmented by jspdf-autotable with the last-table position. */
type JsPDFWithAutoTable = JsPDF & { lastAutoTable?: { finalY: number } };

export interface ExportPanelProps {
  inspectionId: string;
  defects: ResultsDefect[];
  turbineName: string;
  windFarmName: string;
  anchorEl: HTMLElement | null;
  open: boolean;
  onClose: () => void;
  inline?: boolean;
  existingReport?: { storagePath: string; generatedAt?: string; generatedBy?: string } | null;
  blades?: { position: string; serialNumber: string; id: string }[];
  bladeLength?: number;
  inspectionDate?: string;
  windFarmCoords?: { lat: number; lon: number } | null;
  windFarmId?: string;
  turbineId?: string;
  campaignId?: string;
}

export function ExportPanel({
  inspectionId,
  defects,
  turbineName,
  windFarmName,
  open,
  onClose,
  inline,
  blades,
  bladeLength,
  inspectionDate,
  windFarmCoords,
  windFarmId,
  turbineId,
  campaignId: _campaignId,
}: ExportPanelProps) {
  const [language, setLanguage] = useState<'en' | 'es'>('es');
  const [includeDetails, setIncludeDetails] = useState(true);
  const [resolvedFilter, setResolvedFilter] = useState<'all' | 'resolved' | 'unresolved'>('all');
  const [selectedCategories, setSelectedCategories] = useState<Set<number>>(
    new Set([1, 2, 3, 4, 5]),
  );
  const [selectedTypes, setSelectedTypes] = useState<Set<string>>(new Set());
  const [typesInitialized, setTypesInitialized] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingXlsx, setIsGeneratingXlsx] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [lastGeneratedAt, setLastGeneratedAt] = useState<string | null>(null);
  // Storage path of a PREVIOUSLY generated report (persisted in the `report`
  // table). When present, the "Download PDF" button is shown from mount — even
  // across sessions/users — without needing to regenerate.
  const [previousReportPath, setPreviousReportPath] = useState<string | null>(null);

  // Cleanup blob URL on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    };
  }, [pdfBlobUrl]);

  // On mount, check whether a report already exists for this inspection in the
  // `report` table (Supabase). If so, expose the "Download PDF" button using the
  // most recent record's storage_path (ignoring 'pending/' uploads that failed).
  useEffect(() => {
    if (!inspectionId) return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase
          .from('report')
          .select('storage_path, generated_at')
          .eq('reference_id', inspectionId)
          .eq('type', 'inspection')
          .order('generated_at', { ascending: false });
        if (cancelled || !data) return;
        const latest = data
          .find((r) => !!r.storage_path && !r.storage_path.startsWith('pending/'));
        if (latest?.storage_path) {
          setPreviousReportPath(latest.storage_path);
          if (latest.generated_at) {
            setLastGeneratedAt(new Date(latest.generated_at).toLocaleString());
          }
        }
      } catch { /* ignore — button simply won't appear */ }
    })();
    return () => { cancelled = true; };
  }, [inspectionId]);

  // Sections collapsed state
  const [resolvedOpen, setResolvedOpen] = useState(true);
  const [categoryOpen, setCategoryOpen] = useState(true);
  const [typeOpen, setTypeOpen] = useState(true);

  // Compute available categories and types from defects
  const { categoryCounts, availableTypes } = useMemo(() => {
    const catCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const types = new Set<string>();
    for (const d of defects) {
      catCounts[d.severity] = (catCounts[d.severity] || 0) + 1;
      types.add(d.type);
    }
    return { categoryCounts: catCounts, availableTypes: Array.from(types).sort() };
  }, [defects]);

  // Initialize selectedTypes once when availableTypes are computed
  if (!typesInitialized && availableTypes.length > 0) {
    setSelectedTypes(new Set(availableTypes));
    setTypesInitialized(true);
  }

  const toggleCategory = (cat: number) => {
    setSelectedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  const toggleType = (type: string) => {
    setSelectedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  const handleGeneratePDF = async () => {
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
      let pageNum = 0;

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
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const db = supabase as any;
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

      const newPage = () => {
        doc.addPage();
        pageNum++;
        addHeaderFooter(pageNum);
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

      // ═══════════════════════════════════════════════════════════════════════
      // PAGE 1: Cover
      // ═══════════════════════════════════════════════════════════════════════
      pageNum = 1;
      // Cover background: portada.jpeg as full-page background + green overlay
      let coverImageLoaded = false;
      try {
        const portadaImg = new Image();
        portadaImg.crossOrigin = 'anonymous';
        const portadaLoaded = await new Promise<boolean>((resolve) => {
          portadaImg.onload = () => resolve(true);
          portadaImg.onerror = () => resolve(false);
          portadaImg.src = '/portada.png';
        });
        if (portadaLoaded && portadaImg.naturalWidth > 0) {
          // Draw image to canvas with green overlay baked in
          const canvas = document.createElement('canvas');
          canvas.width = portadaImg.naturalWidth;
          canvas.height = portadaImg.naturalHeight;
          const ctx = canvas.getContext('2d')!;
          // Draw the original image
          ctx.drawImage(portadaImg, 0, 0);
          
          // Apply subtle overlay
          ctx.fillStyle = 'rgba(90, 143, 90, 0.55)';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          // Convert to JPEG base64
          const coverBase64 = canvas.toDataURL('image/jpeg', 0.92);
          // Add as full cover page background
          doc.addImage(coverBase64, 'JPEG', 0, 0, pageW, pageH);
          coverImageLoaded = true;
        }
      } catch (e) {
        console.warn('[ExportPanel] Could not load portada.png:', e);
      }

      if (!coverImageLoaded) {
        // Fallback: solid green color
        doc.setFillColor(...PDF_COLORS.coverBg);
        doc.rect(0, 0, pageW, pageH * 0.7, 'F');
      }

      // Logo in top-left corner
      const logoPng = await renderLogoPng();
      if (logoPng) {
        const bytes = new Uint8Array(logoPng);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) {
          binary += String.fromCharCode(bytes[i]!);
        }
        const logoBase64 = 'data:image/png;base64,' + btoa(binary);
        doc.addImage(logoBase64, 'PNG', margin, 15, 60, 20);
      }

      // (Cover decoration removed for clean minimalist style)

      // Title — right-aligned, starting from middle of page downward
      doc.setFontSize(30);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...PDF_COLORS.white);
      const titleLines = t.coverTitle.split('\n');
      let titleY = pageH * 0.73;
      for (const line of titleLines) {
        doc.text(line, pageW - margin, titleY, { align: 'right' });
        titleY += 11;
      }

      // Subtitle info — right-aligned, tight below title
      doc.setFontSize(14);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...PDF_COLORS.white);
      doc.text(windFarmName, pageW - margin, titleY + 6, { align: 'right' });
      doc.text(`${t.turbine}: ${turbineName}`, pageW - margin, titleY + 14, { align: 'right' });
      doc.text(dateStr, pageW - margin, titleY + 22, { align: 'right' });

      // Footer section — white text at page bottom
      const footerStartY = pageH - 15;
      doc.setFontSize(11);
      doc.setTextColor(...PDF_COLORS.white);
      doc.text(t.generatedBy, margin + 10, footerStartY);
      doc.text(windFarmName, margin + 10, footerStartY + 5);
      doc.text(t.withTech, pageW - margin - 10, footerStartY, { align: 'right' });
      doc.text('CORE Insight', pageW - margin - 10, footerStartY + 5, { align: 'right' });

      // ═══════════════════════════════════════════════════════════════════════
      // PAGE 2: Table of Contents
      // ═══════════════════════════════════════════════════════════════════════
      newPage();
      let y = 28;
      y = sectionTitle(t.toc, y);
      y += 10;

      // Professional TOC with dot leaders and section numbers
      // We'll track actual page numbers and fill them in after generation
      const tocSections = [
        { level: 0, num: '1', text: language === 'es' ? 'Resumen Ejecutivo' : 'Executive Summary' },
        { level: 1, num: '1.1', text: language === 'es' ? 'Resumen de defectos' : 'Defect Summary' },
        { level: 1, num: '1.2', text: language === 'es' ? 'Análisis de defectos' : 'Defect Analysis' },
        { level: 0, num: '2', text: language === 'es' ? 'Metodología' : 'Methodology' },
        { level: 1, num: '2.1', text: language === 'es' ? 'Software de inspección' : 'Inspection Software' },
        { level: 1, num: '2.2', text: language === 'es' ? 'Adquisición de datos' : 'Data Acquisition' },
        { level: 1, num: '2.3', text: language === 'es' ? 'Procesamiento de datos' : 'Data Processing' },
        { level: 1, num: '2.4', text: language === 'es' ? 'Definiciones' : 'Definitions' },
        { level: 1, num: '2.5', text: language === 'es' ? 'Categorización' : 'Categorization' },
        { level: 0, num: '3', text: language === 'es' ? 'Detalles de la inspección' : 'Inspection Details' },
        { level: 0, num: '4', text: language === 'es' ? 'Información de la turbina' : 'Turbine Information' },
        { level: 0, num: '5', text: language === 'es' ? 'Resultados por pala' : 'Results by Blade' },
      ];

      for (const item of tocSections) {
        const indent = item.level === 0 ? 0 : 10;
        const fontSize = item.level === 0 ? 11 : 9.5;
        const fontStyle = item.level === 0 ? 'bold' : 'normal';

        doc.setFontSize(fontSize);
        doc.setFont('helvetica', fontStyle);
        doc.setTextColor(...(item.level === 0 ? PDF_COLORS.titleBlue : PDF_COLORS.darkText));

        // Number
        doc.text(item.num, margin + indent, y);
        // Text
        doc.text(item.text, margin + indent + 12, y);

        // Dot leader line
        const textEndX = margin + indent + 12 + doc.getTextWidth(item.text) + 3;
        const lineEndX = pageW - margin - 10;
        doc.setDrawColor(...PDF_COLORS.border);
        doc.setLineDashPattern([0.5, 1.5], 0);
        doc.line(textEndX, y, lineEndX, y);
        doc.setLineDashPattern([], 0);

        // Page number on the right (will be based on section order — pages start at 3)
        const pageOffset = 3; // Cover=1, TOC=2, content starts at 3
        let sectionPage = pageOffset;
        if (item.num.startsWith('1')) sectionPage = 3;
        if (item.num.startsWith('2')) sectionPage = 5;
        if (item.num.startsWith('3')) sectionPage = 6;
        if (item.num.startsWith('4')) sectionPage = 7;
        if (item.num.startsWith('5')) sectionPage = 8;
        doc.setFontSize(fontSize);
        doc.setFont('helvetica', fontStyle);
        doc.setTextColor(...(item.level === 0 ? PDF_COLORS.titleBlue : PDF_COLORS.darkText));
        doc.text(String(sectionPage), pageW - margin, y, { align: 'right' });

        y += item.level === 0 ? 10 : 7;
      }

      // Separator line at bottom of TOC
      y += 5;
      doc.setDrawColor(...PDF_COLORS.green);
      doc.setLineWidth(0.5);
      doc.line(margin, y, pageW - margin, y);
      doc.setLineWidth(0.2);

      // ═══════════════════════════════════════════════════════════════════════
      // PAGE 3: 1. Executive Summary - 1.1 Defect Summary
      // ═══════════════════════════════════════════════════════════════════════
      newPage();
      y = 28;
      y = sectionTitle(t.execSummary, y);
      y = subTitle(t.defectSummary, y + 2);
      y += 4;

      // Per-blade summary table
      const bladeLetters = ['A', 'B', 'C'];
      const bladeSummaryRows = bladeLetters.map((bl) => {
        const bladeDefects = filtered.filter((d) => d.blade === bl).sort((a, b) => Number(a.displayId || 0) - Number(b.displayId || 0));
        return [
          `${t.blade} ${bl}`,
          String(bladeDefects.length),
          String(bladeDefects.filter((d) => d.severity === 5).length),
          String(bladeDefects.filter((d) => d.severity === 4).length),
          String(bladeDefects.filter((d) => d.severity === 3).length),
          String(bladeDefects.filter((d) => d.severity === 2).length),
          String(bladeDefects.filter((d) => d.severity === 1).length),
        ];
      });
      // Total row
      bladeSummaryRows.push([
        'Total',
        String(filtered.length),
        String(filtered.filter((d) => d.severity === 5).length),
        String(filtered.filter((d) => d.severity === 4).length),
        String(filtered.filter((d) => d.severity === 3).length),
        String(filtered.filter((d) => d.severity === 2).length),
        String(filtered.filter((d) => d.severity === 1).length),
      ]);

      autoTable(doc, {
        startY: y,
        head: [[t.blade, t.totalDefects, 'Cat 5', 'Cat 4', 'Cat 3', 'Cat 2', 'Cat 1']],
        body: bladeSummaryRows,
        styles: { fontSize: 9, cellPadding: 3, halign: 'center' },
        headStyles: { fillColor: PDF_COLORS.tableHeaderGray, textColor: 255, fontStyle: 'bold', halign: 'center' },
        columnStyles: {
          2: { fillColor: [255, 235, 235] },
          3: { fillColor: [255, 243, 230] },
          4: { fillColor: [255, 250, 230] },
          5: { fillColor: [230, 248, 250] },
          6: { fillColor: [230, 250, 245] },
        },
        margin: { left: margin, right: margin },
      });

      // Blade diagrams (3 small blades side by side using bladePng)
      const tableEndY = (doc as JsPDFWithAutoTable).lastAutoTable?.finalY || y + 40;
      const diagramStartY = tableEndY + 10;
      const diagramH = 90;
      const diagramW = (contentW - 16) / 3; // 3 columns with 8mm gap between
      const bLen = bladeLength || 43;
      for (let i = 0; i < bladeLetters.length; i++) {
        const bl = bladeLetters[i]!;
        const blDefects = filtered.filter((d) => d.blade === bl).map((d) => ({
          side: d.side,
          distanceFromRoot: d.distanceFromRoot ?? 0,
          cat: d.severity,
          displayId: d.displayId,
        }));
        const dX = margin + i * (diagramW + 8);

        // Blade label above
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...PDF_COLORS.titleBlue);
        doc.text(`${t.blade} ${bl}`, dX + diagramW / 2, diagramStartY - 2, { align: 'center' });

        if (bladePng) {
          // Use real blade SVG (maintain aspect ratio within diagramH)
          const imgW = diagramH / 4.7; // aspect ratio from SVG viewBox
          const imgX = dX + (diagramW - imgW) / 2;
          doc.addImage(bladePng, 'PNG', imgX, diagramStartY, imgW, diagramH);
          // Defect markers
          for (const dm of blDefects) {
            const markerY = diagramStartY + (dm.distanceFromRoot / bLen) * diagramH;
            const color = catColor(dm.cat);
            doc.setFillColor(...color);
            doc.setDrawColor(...color);
            doc.circle(imgX + imgW / 2, markerY, 1.5, 'F');
          }
        } else {
          drawBladeDiagram(doc, dX, diagramStartY, diagramW, diagramH, bLen, blDefects, '');
        }
      }

      // ═══════════════════════════════════════════════════════════════════════
      // PAGE 4: 1.2 Defect Analysis
      // ═══════════════════════════════════════════════════════════════════════
      newPage();
      y = 28;
      y = subTitle(t.defectAnalysis, y);
      y += 4;

      // Category badges with counts
      doc.setFontSize(9);
      let badgeX = margin;
      for (let cat = 5; cat >= 1; cat--) {
        const count = filtered.filter((d) => d.severity === cat).length;
        const color = catColor(cat);
        doc.setFillColor(...color);
        doc.roundedRect(badgeX, y, 30, 10, 2, 2, 'F');
        doc.setTextColor(...PDF_COLORS.white);
        doc.setFont('helvetica', 'bold');
        doc.text(`Cat ${cat}: ${count}`, badgeX + 15, y + 6.5, { align: 'center' });
        badgeX += 34;
      }
      y += 18;

      // Donut charts per blade
      const donutY = y + 5;
      const donutSpacing = contentW / 3;
      const totalDefectsCount = filtered.length;
      for (let i = 0; i < bladeLetters.length; i++) {
        const bl = bladeLetters[i]!;
        const blCount = filtered.filter((d) => d.blade === bl).length;
        const cx = margin + donutSpacing * i + donutSpacing / 2;
        const cy = donutY + 18;
        if (blCount === 0) {
          doc.setFontSize(8);
          doc.setFont('helvetica', 'italic');
          doc.setTextColor(...PDF_COLORS.mutedText);
          doc.text(`${t.noDefects} ${bl}`, cx, cy, { align: 'center' });
        } else {
          const pct = totalDefectsCount > 0 ? (blCount / totalDefectsCount) * 100 : 0;
          drawDonutChart(doc, cx, cy, 14, 8, pct, `${t.blade} ${bl}`, PDF_COLORS.orange);
        }
      }
      y = donutY + 42;

      // Type by category table
      doc.setTextColor(...PDF_COLORS.darkText);
      const typeMap: Record<string, Record<number, number>> = {};
      for (const d of filtered) {
        if (!typeMap[d.type]) typeMap[d.type] = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        typeMap[d.type]![d.severity] = (typeMap[d.type]![d.severity] || 0) + 1;
      }
      const typeRows = Object.entries(typeMap).map(([type, cats]) => {
        const total = Object.values(cats).reduce((a, b) => a + b, 0);
        return [type, String(total), String(cats[5] || 0), String(cats[4] || 0), String(cats[3] || 0), String(cats[2] || 0), String(cats[1] || 0)];
      });

      autoTable(doc, {
        startY: y,
        head: [[t.type, 'Total', 'Cat 5', 'Cat 4', 'Cat 3', 'Cat 2', 'Cat 1']],
        body: typeRows,
        styles: { fontSize: 8, cellPadding: 3, halign: 'center' },
        headStyles: { fillColor: PDF_COLORS.tableHeaderGray, textColor: 255, fontStyle: 'bold', halign: 'center' },
        columnStyles: { 0: { halign: 'left' } },
        margin: { left: margin, right: margin },
      });

      // ═══════════════════════════════════════════════════════════════════════
      // PAGE 5: 2. Methodology
      // ═══════════════════════════════════════════════════════════════════════
      newPage();
      y = 28;
      y = sectionTitle(t.methodology, y);
      y += 2;

      // 2.1
      y = subTitle(t.methodSoftware, y);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...PDF_COLORS.darkText);
      const softwareText = language === 'es'
        ? 'CORE Insight es una plataforma de software para la inspección digital de palas de aerogeneradores que utiliza drones para detecta defectos estructurales.'
        : 'CORE Insight is a software platform for digital wind turbine blade inspection that uses drones to detect structural defects.';
      const lines1 = doc.splitTextToSize(softwareText, contentW);
      doc.text(lines1, margin, y);
      y += lines1.length * 4.5 + 6;

      // 2.2
      y = subTitle(t.methodAcquisition, y);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...PDF_COLORS.darkText);
      const acqText = language === 'es'
        ? 'Los datos se adquieren mediante vuelos de dron planificados con rutas de vuelo optimizadas para capturar todas las superficies de las palas con alta resolución.'
        : 'Data is acquired through planned drone flights with optimized flight paths to capture all blade surfaces at high resolution.';
      const lines2 = doc.splitTextToSize(acqText, contentW);
      doc.text(lines2, margin, y);
      y += lines2.length * 4.5 + 6;

      // 2.3
      y = subTitle(t.methodProcessing, y);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...PDF_COLORS.darkText);
      const procText = language === 'es'
        ? 'El procesamiento de datos incluye la detección de defectos mediante inspección, revisión y validación por parte de ingenieros certificados.'
        : 'Data processing includes defect detection through inspection, review and validation by certified engineers.';
      const lines3 = doc.splitTextToSize(procText, contentW);
      doc.text(lines3, margin, y);
      y += lines3.length * 4.5 + 8;

      // 2.4 Definitions table
      y = subTitle(t.methodDefinitions, y);
      const defRows = language === 'es'
        ? [
            ['SS', 'Lado de succión (Suction Side)'],
            ['PS', 'Lado de presión (Pressure Side)'],
            ['LE', 'Borde de ataque (Leading Edge)'],
            ['TE', 'Borde de fuga (Trailing Edge)'],
            ['SMT', 'Montaje superior (Surface Mount)'],
            ['LPS', 'Sistema de protección contra rayos'],
          ]
        : [
            ['SS', 'Suction Side'],
            ['PS', 'Pressure Side'],
            ['LE', 'Leading Edge'],
            ['TE', 'Trailing Edge'],
            ['SMT', 'Surface Mount'],
            ['LPS', 'Lightning Protection System'],
          ];

      autoTable(doc, {
        startY: y,
        head: [[language === 'es' ? 'Término' : 'Term', language === 'es' ? 'Definición' : 'Definition']],
        body: defRows,
        styles: { fontSize: 8, cellPadding: 2.5 },
        headStyles: { fillColor: PDF_COLORS.tableHeaderGray, textColor: 255, fontStyle: 'bold' },
        margin: { left: margin, right: margin },
        tableWidth: contentW * 0.7,
      });
      {
        const fy = (doc as JsPDFWithAutoTable).lastAutoTable?.finalY;
        y = fy ? fy + 8 : y + 50;
      }

      // 2.5 Categorization table
      if (y > pageH - 80) { newPage(); y = 28; }
      y = subTitle(t.methodCategorization, y);
      const catRows = language === 'es'
        ? [
            ['1', 'Cosmetica', 'Daño superficial sin impacto estructural', 'Turbina continua en operación. Sin acción requerida.'],
            ['2', 'Menor', 'Daño menor con bajo riesgo', 'Turbina continua en operación. Planificar solo si hay otros daños a reparar. En caso de no realizar reparación, monitorear anualmente.'],
            ['3', 'Moderada', 'Daño menor, sin compromiso estructural.', 'Turbina continua en operación. Planificar reparacion de daños en los proximos 3 meses. En caso de no realizar reparación, monitorear cada 3 meses.'],
            ['4', 'Mayor', 'Daño significativo sin compromiso de operación de la turbina durante los proximos 3 meses. Requiere pronta atención.', 'Turbina continua en operación. Requiere soporte tecnico especializado de palas y planificar reparacion de daños inmediata. En caso de no realizar reparacion, monitorear mensualmente.'],
            ['5', 'Critico', 'Daño severo que requiere accion inmediata.', 'Detener inmediata el Aerogenerador. ¡Seguridad no garantizada! Reparación urgente.'],
          ]
        : [
            ['1', 'Cosmetic', 'Superficial damage with no structural impact', 'Turbine continues in operation. No action required.'],
            ['2', 'Minor', 'Minor damage with low risk', 'Turbine continues in operation. Plan only if there are other damages to repair. If no repair, monitor annually.'],
            ['3', 'Moderate', 'Minor damage, no structural compromise.', 'Turbine continues in operation. Plan damage repair within 3 months. If no repair, monitor every 3 months.'],
            ['4', 'Major', 'Significant damage without compromising turbine operation for the next 3 months. Requires prompt attention.', 'Turbine continues in operation. Requires specialized blade technical support and plan immediate damage repair. If no repair, monitor monthly.'],
            ['5', 'Critical', 'Severe damage requiring immediate action.', 'Immediately stop the Wind Turbine. Safety not guaranteed! Urgent repair.'],
          ];

      autoTable(doc, {
        startY: y,
        head: [['Cat', language === 'es' ? 'Severidad' : 'Severity', language === 'es' ? 'Tipo de daño' : 'Damage type', language === 'es' ? 'Acción requerida' : 'Required action']],
        body: catRows,
        styles: { fontSize: 8, cellPadding: 2.5 },
        headStyles: { fillColor: PDF_COLORS.tableHeaderGray, textColor: 255, fontStyle: 'bold' },
        bodyStyles: { textColor: [0, 0, 0] },
        didParseCell: (data) => {
          if (data.section === 'body') {
            const catNum = parseInt((data.row.raw as string[])[0] as string, 10);
            // Row colors from reference image: teal 1-2, amber 3, orange 4, red 5
            const rowColors: Record<number, [number, number, number]> = {
              1: [0, 139, 148],    // teal/cyan
              2: [0, 139, 148],    // teal/cyan
              3: [255, 179, 0],    // amber/gold
              4: [255, 140, 0],    // orange
              5: [255, 0, 0],      // red
            };
            if (rowColors[catNum]) {
              data.cell.styles.fillColor = rowColors[catNum];
              data.cell.styles.textColor = [255, 255, 255];
            }
            if (data.column.index === 0) {
              data.cell.styles.fontStyle = 'bold';
              data.cell.styles.fontSize = 14;
            }
            if (data.column.index === 1) {
              data.cell.styles.fontStyle = 'bold';
            }
          }
          if (data.section === 'head') {
            data.cell.styles.fillColor = [160, 160, 160];
            data.cell.styles.textColor = [255, 255, 255];
          }
        },
        margin: { left: margin, right: margin },
      });

      // ═══════════════════════════════════════════════════════════════════════
      // PAGE 6: 3. Inspection Details
      // ═══════════════════════════════════════════════════════════════════════
      newPage();
      y = 28;
      y = sectionTitle(t.inspectionDetails, y);
      y += 2;

      // 3.1 Operational Summary
      y = subTitle(t.opSummary, y);
      autoTable(doc, {
        startY: y,
        body: [
          [t.inspMethod, 'CORE Insight'],
          [t.inspectedOn, dateStr],
          [t.inspectedBy, inspectedByName],
          [t.avgGSD, '0.07 cm/pixel'],
        ],
        styles: { fontSize: 9, cellPadding: 3 },
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 } },
        margin: { left: margin, right: margin },
        tableWidth: contentW * 0.7,
        theme: 'grid',
      });
      {
        const fy = (doc as JsPDFWithAutoTable).lastAutoTable?.finalY;
        y = fy ? fy + 12 : y + 40;
      }

      // 3.2 Report Details
      // Get current user's full name — prefer the profile (name + last_name),
      // fall back to auth metadata, then email.
      let userFullName = 'Inspector';
      try {
        const { data: authUser } = await supabase.auth.getUser();
        if (authUser?.user) {
          // 1) Try the user's profile (name + last_name).
          const { data: profile } = await supabase
            .from('profiles')
            .select('name, last_name')
            .eq('id', authUser.user.id)
            .single();
          if (profile?.name) {
            userFullName = fullName(profile);
          } else {
            // 2) Fall back to auth metadata.
            const meta = authUser.user.user_metadata || {};
            if (meta.full_name) {
              userFullName = meta.full_name;
            } else if (meta.name) {
              userFullName = meta.name;
            } else if (meta.first_name || meta.last_name) {
              userFullName = `${meta.first_name || ''} ${meta.last_name || ''}`.trim();
            }
          }
          // 3) Only fall back to email if nothing else available.
          if (userFullName === 'Inspector' && authUser.user.email) {
            userFullName = authUser.user.email.split('@')[0] || authUser.user.email;
          }
        }
      } catch { /* fallback to 'Inspector' */ }

      y = subTitle(t.reportDetails, y);
      autoTable(doc, {
        startY: y,
        body: [
          [t.reportDate, nowStr],
          [t.generatedByLabel, userFullName],
          [t.analyzedBy, userFullName],
        ],
        styles: { fontSize: 9, cellPadding: 3 },
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 } },
        margin: { left: margin, right: margin },
        tableWidth: contentW * 0.7,
        theme: 'grid',
      });

      // ═══════════════════════════════════════════════════════════════════════
      // PAGE 7: 4. Turbine Information
      // ═══════════════════════════════════════════════════════════════════════
      newPage();
      y = 28;
      y = sectionTitle(t.turbineInfo, y);
      y += 2;

      // 4.1 Summary — fetch turbine model, power, commission date
      let turbineModel = 'N/A';
      let turbinePower = 'N/A';
      let turbineCommission = 'N/A';
      if (turbineId) {
        try {
          const { data: tData } = await supabase
            .from('turbine')
            .select('model, power_kw, powering_date')
            .eq('id', turbineId)
            .single();
          if (tData) {
            if (tData.model) turbineModel = tData.model;
            if (tData.power_kw) turbinePower = `${tData.power_kw} kW`;
            if (tData.powering_date) turbineCommission = new Date(tData.powering_date).toLocaleDateString(language === 'es' ? 'es-CL' : 'en-US');
          }
        } catch { /* fallback to N/A */ }
      }

      y = subTitle(t.turbineSummary, y);
      autoTable(doc, {
        startY: y,
        body: [
          [t.installName, windFarmName],
          [t.turbine, turbineName],
          [t.serialNumber, primarySerial],
          [t.model, turbineModel],
          [t.totalPower, turbinePower],
          [t.commissionDate, turbineCommission],
        ],
        styles: { fontSize: 9, cellPadding: 3 },
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 } },
        margin: { left: margin, right: margin },
        tableWidth: contentW * 0.7,
        theme: 'grid',
      });
      {
        const fy = (doc as JsPDFWithAutoTable).lastAutoTable?.finalY;
        y = fy ? fy + 12 : y + 50;
      }

      // 4.2 Location (terrain map with turbine icon + Google Maps link)
      const locationTitle = language === 'es' ? '4.2 Ubicación' : '4.2 Location';
      y = subTitle(locationTitle, y);
      const mapH = 45;
      if (windFarmCoords) {
        // Generate a terrain map by compositing OSM tiles on canvas
        let mapLoaded = false;
        try {
          const zoom = 13;
          const lat = windFarmCoords.lat;
          const lon = windFarmCoords.lon;
          // Convert lat/lon to tile coords
          const n = Math.pow(2, zoom);
          const xtile = Math.floor((lon + 180) / 360 * n);
          const ytile = Math.floor((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * n);
          
          // Load a 4x3 grid of tiles for a wider terrain view
          const tileSize = 256;
          const gridW = 4;
          const gridH = 3;
          const canvas = document.createElement('canvas');
          canvas.width = tileSize * gridW;
          canvas.height = tileSize * gridH;
          const ctx = canvas.getContext('2d')!;
          
          const tilePromises: Promise<void>[] = [];
          for (let dx = -2; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
              const tx = xtile + dx;
              const ty = ytile + dy;
              const tileUrl = `https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`;
              tilePromises.push(new Promise<void>((resolve) => {
                const tileImg = new Image();
                tileImg.crossOrigin = 'anonymous';
                tileImg.onload = () => {
                  ctx.drawImage(tileImg, (dx + 2) * tileSize, (dy + 1) * tileSize);
                  resolve();
                };
                tileImg.onerror = () => resolve();
                tileImg.src = tileUrl;
              }));
            }
          }
          await Promise.race([Promise.all(tilePromises), new Promise(r => setTimeout(r, 10000))]);
          
          // Draw wind turbine icon at center
          const cx = canvas.width / 2;
          const cy = canvas.height / 2;
          const turbineScale = 2.5;
          ctx.save();
          ctx.translate(cx, cy);
          // Tower
          ctx.strokeStyle = '#1565C0';
          ctx.lineWidth = 3 * turbineScale;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, 18 * turbineScale);
          ctx.stroke();
          // Hub
          ctx.fillStyle = '#1565C0';
          ctx.beginPath();
          ctx.arc(0, 0, 3 * turbineScale, 0, Math.PI * 2);
          ctx.fill();
          // 3 blades (120° apart)
          ctx.strokeStyle = '#1565C0';
          ctx.lineWidth = 2.5 * turbineScale;
          ctx.lineCap = 'round';
          for (let i = 0; i < 3; i++) {
            const angle = (i * 120 - 90) * Math.PI / 180;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(angle) * 16 * turbineScale, Math.sin(angle) * 16 * turbineScale);
            ctx.stroke();
          }
          ctx.restore();
          
          const mapBase64 = canvas.toDataURL('image/jpeg', 0.88);
          if (canvas.width > 100) {
            doc.addImage(mapBase64, 'JPEG', margin, y, contentW, mapH);
            mapLoaded = true;
          }
        } catch { /* fallback */ }
        if (!mapLoaded) {
          drawMapPlaceholder(doc, margin, y, contentW, mapH, windFarmName, windFarmCoords);
        }
        y += mapH + 3;
        // Google Maps clickable link
        const gmapsUrl = `https://www.google.com/maps?q=${windFarmCoords.lat},${windFarmCoords.lon}&z=14&t=k`;
        const linkLabel = language === 'es' ? 'Ver ubicación en Google Maps' : 'View location on Google Maps';
        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(0, 100, 200);
        doc.textWithLink(linkLabel, margin, y, { url: gmapsUrl });
        doc.setTextColor(...PDF_COLORS.darkText);
        y += 10;
      } else {
        drawMapPlaceholder(doc, margin, y, contentW, mapH, windFarmName, null);
        y += mapH + 10;
      }

      // 4.3 Blade Details
      y = subTitle(t.bladeDetails, y);
      const bladeDetailRows = [
        [t.manufacturer, turbineModel],
        [t.length, `${bladeLength || 43}m`],
        [`${t.blade} A`, bladeSerials['A'] || 'N/A'],
        [`${t.blade} B`, bladeSerials['B'] || 'N/A'],
        [`${t.blade} C`, bladeSerials['C'] || 'N/A'],
      ];
      autoTable(doc, {
        startY: y,
        body: bladeDetailRows,
        styles: { fontSize: 9, cellPadding: 3 },
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 } },
        margin: { left: margin, right: margin },
        tableWidth: contentW * 0.7,
        theme: 'grid',
      });
      {
        const fy = (doc as JsPDFWithAutoTable).lastAutoTable?.finalY;
        y = fy ? fy + 12 : y + 40;
      }

      // 4.4 Inspection History
      y = subTitle(t.inspHistory, y);
      autoTable(doc, {
        startY: y,
        head: [[language === 'es' ? 'Fecha' : 'Date', t.totalDefects]],
        body: [[dateStr, String(filtered.length)]],
        styles: { fontSize: 9, cellPadding: 3 },
        headStyles: { fillColor: PDF_COLORS.tableHeaderGray, textColor: 255, fontStyle: 'bold' },
        margin: { left: margin, right: margin },
        tableWidth: contentW * 0.5,
      });

      // ═══════════════════════════════════════════════════════════════════════
      // PAGES 8+: 5. Results by Blade
      // ═══════════════════════════════════════════════════════════════════════
      newPage();
      y = 28;
      y = sectionTitle(t.results, y);
      y += 4;

      // Clickable link to app Results view
      if (windFarmId && turbineId) {
        const resultsUrl = `${appBaseUrl}/inspections/${inspectionId}/workflow?step=4`;
        const linkText = language === 'es' ? 'Ver todos los defectos en CORE Insight' : 'View all defects in CORE Insight';
        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(0, 166, 255);
        doc.text(linkText, margin, y);
        const linkTextW = doc.getTextWidth(linkText);
        doc.link(margin, y - 4, linkTextW, 5, { url: resultsUrl });
        doc.setTextColor(...PDF_COLORS.darkText);
        y += 8;
      }

      let bladeIdx = 1;
      for (const bl of bladeLetters) {
        const bladeDefects = filtered.filter((d) => d.blade === bl).sort((a, b) => Number(a.displayId || 0) - Number(b.displayId || 0));
        const serial = bladeSerials[bl] || 'N/A';

        if (y > pageH - 160) { newPage(); y = 28; }

        // Blade header
        y = subTitle(`5.${bladeIdx}. ${t.bladeSummary} ${bl} - ${serial}`, y);
        y += 2;

        if (bladeDefects.length === 0) {
          doc.setFontSize(9);
          doc.setFont('helvetica', 'italic');
          doc.setTextColor(...PDF_COLORS.mutedText);
          doc.text(`${t.noDefects} ${bl}`, margin, y);
          y += 10;
        } else {
          // Blade SVG on the left (use rasterized bladePng with correct aspect ratio)
          const blDefMarkers = bladeDefects.map((d) => ({
            side: d.side,
            distanceFromRoot: d.distanceFromRoot ?? 0,
            cat: d.severity,
            displayId: d.displayId,
          }));
          // Cap diagram height to available space on page (pageH - y - footer margin)
          const availableH = pageH - y - 25;
          const diagramH = Math.min(availableH, Math.min(140, bladeDefects.length * 15 + 50));
          const bladeW = Math.min(25, diagramH / 4.7); // maintain SVG aspect ratio, max 25mm wide

          if (bladePng) {
            // Blade label above
            doc.setFontSize(8);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(...PDF_COLORS.titleBlue);
            doc.text(`${t.blade} ${bl}`, margin + bladeW / 2, y - 2, { align: 'center' });
            // Draw blade image with correct aspect ratio
            doc.addImage(bladePng, 'PNG', margin, y, bladeW, diagramH);
            // Defect markers
            for (const dm of blDefMarkers) {
              const markerY = y + (dm.distanceFromRoot / (bladeLength || 43)) * diagramH;
              const color = catColor(dm.cat);
              doc.setFillColor(...color);
              doc.setDrawColor(...color);
              doc.circle(margin + bladeW / 2, markerY, 2, 'F');
            }
          } else {
            drawBladeDiagram(doc, margin, y, 40, diagramH, bladeLength || 43, blDefMarkers, `${t.blade} ${bl}`);
          }

          // Defects summary table for this blade (to the right of the blade)
          const bladeTableRows = bladeDefects.map((d, i) => [
            String(i + 1),
            d.displayId,
            d.type,
            String(d.severity),
            d.side,
            `${d.distanceFromRoot?.toFixed(1) ?? '-'} m`,
          ]);

          autoTable(doc, {
            startY: y,
            head: [['#', 'ID', t.type, 'Cat.', t.side, t.distance]],
            body: bladeTableRows,
            styles: { fontSize: 8, cellPadding: 2.5 },
            headStyles: { fillColor: PDF_COLORS.tableHeaderGray, textColor: 255, fontStyle: 'bold' },
            columnStyles: { 3: { halign: 'center' }, 4: { halign: 'center' }, 5: { halign: 'center' } },
            didParseCell: (data) => {
              if (data.section === 'body' && data.column.index === 3) {
                const catNum = parseInt(data.cell.raw as string, 10);
                if (catNum >= 1 && catNum <= 5) {
                  data.cell.styles.fillColor = catColor(catNum);
                  data.cell.styles.textColor = [255, 255, 255];
                  data.cell.styles.fontStyle = 'bold';
                }
              }
            },
            margin: { left: margin + bladeW + 8, right: margin },
          });
          const tableBottom = (doc as JsPDFWithAutoTable).lastAutoTable?.finalY || y + 30;
          y = Math.max(tableBottom, y + diagramH) + 8;
        }
        bladeIdx++;
      }

      // ═══════════════════════════════════════════════════════════════════════
      // Defect Details (if includeDetails is ON)
      // ═══════════════════════════════════════════════════════════════════════
      if (includeDetails) {
        // Pre-load defect images: fetch signed URLs from DB in batch, then download in parallel
        const imageCache: Record<string, ImageWithDims> = {};
        const annotRotationMap: Record<string, number> = {};
        try {
          const annotIds = filtered.map(d => d.id).filter(Boolean);
          if (annotIds.length > 0) {
            // Step 1: Get thumbnail_ids for all annotations
            const { data: annots } = await supabase
              .from('annotation')
              .select('id, thumbnail_id')
              .in('id', annotIds);

            if (annots && annots.length > 0) {
              const thumbIds = annots.map(a => a.thumbnail_id).filter(Boolean) as string[];
              if (thumbIds.length > 0) {
                // Step 2: Get storage paths for all photos.
                // `inspection_photo` is not in the generated Supabase types,
                // so this table access must bypass the typed client.
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const { data: photos } = await (supabase as any)
                  .from('inspection_photo')
                  .select('id, storage_path, metadata')
                  .in('id', thumbIds);

                if (photos && photos.length > 0) {
                  const photoMap: Record<string, string> = {};
                  const rotationMap: Record<string, number> = {};
                  const photoRows = photos as Array<{
                    id: string;
                    storage_path: string | null;
                    metadata: { rotation?: number } | null;
                  }>;
                  for (const p of photoRows) {
                    if (p.storage_path) photoMap[p.id] = p.storage_path;
                    rotationMap[p.id] = p.metadata?.rotation || 0;
                  }

                  // Step 3: Generate signed URLs in batch
                  const assetPaths = Object.values(photoMap).filter((p: string) => p.startsWith('inspection-imports/'));
                  const inspPaths = Object.values(photoMap).filter((p: string) => !p.startsWith('inspection-imports/'));
                  const signedMap: Record<string, string> = {};

                  const [aRes, iRes] = await Promise.all([
                    assetPaths.length > 0 ? supabase.storage.from('asset-documents').createSignedUrls(assetPaths, 600) : { data: null },
                    inspPaths.length > 0 ? supabase.storage.from('inspection-photos').createSignedUrls(inspPaths, 600) : { data: null },
                  ]);
                  if (aRes.data) aRes.data.forEach((item, i) => { if (item?.signedUrl && !item.error) signedMap[assetPaths[i]!] = item.signedUrl; });
                  if (iRes.data) iRes.data.forEach((item, i) => { if (item?.signedUrl && !item.error) signedMap[inspPaths[i]!] = item.signedUrl; });

                  // Step 4: Map annotation_id → signed URL
                  const annotUrlMap: Record<string, string> = {};
                  for (const a of annots) {
                    if (a.thumbnail_id && photoMap[a.thumbnail_id]) {
                      const url = signedMap[photoMap[a.thumbnail_id]!];
                      if (url) annotUrlMap[a.id] = url;
                    }
                    if (a.thumbnail_id) {
                      annotRotationMap[a.id] = rotationMap[a.thumbnail_id] || 0;
                    }
                  }

                  // Step 5: Download all images in parallel with 15s global timeout
                  const entries = Object.entries(annotUrlMap);
                  if (entries.length > 0) {
                    await Promise.race([
                      Promise.allSettled(entries.map(async ([annotId, url]) => {
                        const imgData = await loadImageAsBase64(url);
                        if (imgData) imageCache[annotId] = imgData;
                      })),
                      new Promise(resolve => setTimeout(resolve, 30000)),
                    ]);
                  }
                }
              }
            }
          }
        } catch {
          // Continue without images if anything fails
        }

        // Also try d.images as fallback (for when photoPathMap had valid URLs)
        await runPool(
          filtered.filter(
            (d) => !imageCache[d.id] && d.images && d.images.length > 0 && d.images[0]!.startsWith('http'),
          ),
          async (d) => {
            try {
              const imgData = await loadImageAsBase64(d.images![0]!);
              if (imgData) imageCache[d.id] = imgData;
            } catch { /* skip */ }
          },
        );

        for (const d of filtered) {
          // Ensure enough space for defect info + image together (~150mm needed)
          if (y > pageH - 150) { newPage(); y = 28; }

          // Defect header in green accent
          doc.setFontSize(11);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(...PDF_COLORS.green);
          doc.text(`${t.defect} #${d.displayId}`, margin, y);
          y += 7;

          // Blade image on the left + info table on the right (using bladePng)
          const profileH = 55;
          const profileX = margin;

          if (bladePng) {
            const bImgW = 12;
            const bImgH = profileH;
            doc.addImage(bladePng, 'PNG', profileX, y, bImgW, bImgH);
            // Defect marker on blade image
            const defectMarkerY = y + ((d.distanceFromRoot ?? 0) / (bladeLength || 43)) * bImgH;
            const defectColor = catColor(d.severity);
            doc.setFillColor(...defectColor);
            doc.setDrawColor(...defectColor);
            doc.circle(profileX + bImgW / 2, defectMarkerY, 1.5, 'F');
          }

          // Info table (shifted right to make room for blade)
          const tableLeftMargin = margin + 18;
          const sizeStr = (d.widthCm && d.heightCm)
            ? `${d.widthCm} x ${d.heightCm} cm`
            : '-';
          const detailRows = [
            [t.category, String(d.severity)],
            [t.side, d.side],
            [t.type, d.type],
            [t.distance, `${d.distanceFromRoot?.toFixed(1) ?? '-'} m`],
            [t.size, sizeStr],
          ];
          if (d.notes) {
            const cleanNote = d.notes.replace(/^\[oval\]/, '').replace(/^\[pencil\].*?\|\|\|/, '').replace(/^\[pencil\].*$/, '');
            if (cleanNote) detailRows.push([t.note, cleanNote]);
          }
          if (d.rootCause) detailRows.push([t.rootCause, d.rootCause]);
          if (d.nextStep) detailRows.push([t.nextStep, d.nextStep]);
          detailRows.push([t.status, d.resolved ? t.resolved : t.unresolved]);

          autoTable(doc, {
            startY: y,
            body: detailRows,
            styles: { fontSize: 8, cellPadding: 2.5 },
            columnStyles: { 0: { fontStyle: 'bold', cellWidth: 40 } },
            margin: { left: tableLeftMargin, right: margin },
            tableWidth: contentW - (tableLeftMargin - margin),
            theme: 'grid',
            didParseCell: (data) => {
              // Color the category value cell
              if (data.section === 'body' && data.row.index === 0 && data.column.index === 1) {
                const catNum = parseInt(data.cell.raw as string, 10);
                if (catNum >= 1 && catNum <= 5) {
                  data.cell.styles.fillColor = catColor(catNum);
                  data.cell.styles.textColor = [255, 255, 255];
                  data.cell.styles.fontStyle = 'bold';
                }
              }
            },
          });
          const detailTableEnd = (doc as JsPDFWithAutoTable).lastAutoTable?.finalY || y + 40;
          y = Math.max(detailTableEnd, y + profileH + 5) + 5;

          // Clickable link per defect
          if (windFarmId && turbineId) {
            const defectUrl = `${appBaseUrl}/inspections/${inspectionId}/workflow?step=4&tab=details&defectId=${d.displayId}`;
            const defectLinkText = language === 'es'
              ? 'Ver más información sobre este defecto en CORE Insight'
              : 'View more information about this defect in CORE Insight';
            doc.setFontSize(8);
            doc.setFont('helvetica', 'italic');
            doc.setTextColor(0, 166, 255);
            doc.text(defectLinkText, tableLeftMargin, y);
            const defectLinkW = doc.getTextWidth(defectLinkText);
            doc.link(tableLeftMargin, y - 4, defectLinkW, 5, { url: defectUrl });
            doc.setTextColor(...PDF_COLORS.darkText);
            doc.setFont('helvetica', 'normal');
            y += 7;
          }

          // Use pre-loaded image from cache
          const cachedImg = imageCache[d.id];
          if (cachedImg) {
            // Calculate dimensions preserving aspect ratio within a bounding box
            // Account for rotation when computing aspect ratio
            const imgRotation = annotRotationMap[d.id] || 0;
            const rotatedW = (imgRotation === 90 || imgRotation === 270) ? cachedImg.height : cachedImg.width;
            const rotatedH = (imgRotation === 90 || imgRotation === 270) ? cachedImg.width : cachedImg.height;
            const maxImgW = contentW * 0.9;
            const maxImgH = 120; // max height in mm
            const aspectRatio = rotatedW / rotatedH;
            let imgW = maxImgW;
            let imgH = imgW / aspectRatio;
            if (imgH > maxImgH) { imgH = maxImgH; imgW = imgH * aspectRatio; }
            const imgX = margin + (contentW - imgW) / 2;
            if (y + imgH > pageH - 20) { newPage(); y = 28; }
            doc.setDrawColor(200, 200, 200);
            doc.roundedRect(imgX - 1, y - 1, imgW + 2, imgH + 2, 2, 2, 'S');

            // Draw image with annotation overlay baked in using canvas
            try {
              const img = new Image();
              img.crossOrigin = 'anonymous';
              const imgLoaded = await new Promise<boolean>((resolve) => {
                img.onload = () => resolve(true);
                img.onerror = () => resolve(false);
                img.src = cachedImg.dataUrl;
              });
              if (imgLoaded && img.naturalWidth > 0) {
                const rotation = annotRotationMap?.[d.id] || 0;
                const canvas = document.createElement('canvas');
                const origW = img.naturalWidth;
                const origH = img.naturalHeight;

                // If rotated 90/270, swap canvas dimensions
                if (rotation === 90 || rotation === 270) {
                  canvas.width = origH;
                  canvas.height = origW;
                } else {
                  canvas.width = origW;
                  canvas.height = origH;
                }

                const ctx = canvas.getContext('2d')!;
                ctx.translate(canvas.width / 2, canvas.height / 2);
                ctx.rotate((rotation * Math.PI) / 180);
                ctx.drawImage(img, -origW / 2, -origH / 2);
                // Reset transform for annotation overlay
                ctx.setTransform(1, 0, 0, 1, 0, 0);

                // Draw annotation overlay (red rectangle based on annotation coords)
                // Get annotation data for this defect
                const annId = d.id;
                try {
                  const { data: annData } = await supabase
                    .from('annotation')
                    .select('x, y, w, h, angle, note')
                    .eq('id', annId)
                    .single();
                  if (annData && annData.x && annData.y && annData.w) {
                    const cw = canvas.width;
                    const ch = canvas.height;
                    ctx.strokeStyle = '#FF3300';
                    ctx.lineWidth = Math.max(3, cw * 0.004);
                    ctx.lineCap = 'round';
                    ctx.lineJoin = 'round';

                    if (annData.note && annData.note.startsWith('[pencil]')) {
                      // Pencil annotation: draw closed polygon (orange border + semi-transparent fill)
                      try {
                        const pointsJson = annData.note.replace('[pencil]', '').split('|||')[0] || '[]';
                        const points: { x: number; y: number }[] = JSON.parse(pointsJson);
                        if (points.length >= 2) {
                          ctx.beginPath();
                          ctx.moveTo(points[0]!.x / 100 * cw, points[0]!.y / 100 * ch);
                          for (let i = 1; i < points.length; i++) {
                            ctx.lineTo(points[i]!.x / 100 * cw, points[i]!.y / 100 * ch);
                          }
                          // Close the polygon (connect last vertex back to the first)
                          ctx.closePath();
                          const prevStroke = ctx.strokeStyle;
                          const prevFill = ctx.fillStyle;
                          ctx.fillStyle = 'rgba(255,102,0,0.08)';
                          ctx.strokeStyle = '#FF6600';
                          ctx.fill();
                          ctx.stroke();
                          ctx.strokeStyle = prevStroke;
                          ctx.fillStyle = prevFill;
                        }
                      } catch { /* skip */ }
                    } else if (annData.note && annData.note.startsWith('[oval]')) {
                      // Oval annotation: draw ellipse
                      const cxPx = (annData.x / 100) * cw;
                      const cyPx = (annData.y / 100) * ch;
                      const rxPx = (annData.w / 2 / 100) * cw;
                      const ryPx = ((annData.h || 3) / 2 / 100) * ch;
                      const rad = (annData.angle || 0) * (Math.PI / 180);
                      ctx.save();
                      ctx.translate(cxPx, cyPx);
                      ctx.rotate(rad);
                      ctx.beginPath();
                      ctx.ellipse(0, 0, rxPx, ryPx, 0, 0, 2 * Math.PI);
                      ctx.restore();
                      ctx.stroke();
                    } else {
                      // Coordinates: x,y = center (%), w = line length (%), h = perpendicular width (%)
                      // In AnnotateStep SVG: x% = fraction of container width, y% = fraction of container height
                      // On canvas: convert each axis independently (x→cw, y→ch) like the SVG does
                      const rad = (annData.angle || 0) * (Math.PI / 180);
                      const halfW = annData.w / 2; // in % units
                      const halfH = (annData.h || 3) / 2; // in % units
                      // Center in pixels
                      const centerX = (annData.x / 100) * cw;
                      const centerY = (annData.y / 100) * ch;
                      // Start/end of line axis (cos component → x-axis %, sin component → y-axis %)
                      const cosR = Math.cos(rad);
                      const sinR = Math.sin(rad);
                      const startX = centerX - (halfW * cosR / 100) * cw;
                      const startY = centerY - (halfW * sinR / 100) * ch;
                      const endX = centerX + (halfW * cosR / 100) * cw;
                      const endY = centerY + (halfW * sinR / 100) * ch;
                      // Normal vector components (perpendicular to line) — also split by axis
                      const nxPx = (-sinR * halfH / 100) * cw;
                      const nyPx = (cosR * halfH / 100) * ch;
                      // 4 corners
                      const p1x = startX + nxPx; const p1y = startY + nyPx;
                      const p2x = endX + nxPx; const p2y = endY + nyPx;
                      const p3x = endX - nxPx; const p3y = endY - nyPx;
                      const p4x = startX - nxPx; const p4y = startY - nyPx;
                      ctx.beginPath();
                      ctx.moveTo(p1x, p1y);
                      ctx.lineTo(p2x, p2y);
                      ctx.lineTo(p3x, p3y);
                      ctx.lineTo(p4x, p4y);
                      ctx.closePath();
                      ctx.stroke();
                    }
                  }
                } catch { /* skip annotation overlay if query fails */ }

                const finalBase64 = canvas.toDataURL('image/jpeg', 0.90);
                doc.addImage(finalBase64, 'JPEG', imgX, y, imgW, imgH);
              } else {
                doc.addImage(cachedImg.dataUrl, 'JPEG', imgX, y, imgW, imgH);
              }
            } catch {
              doc.addImage(cachedImg.dataUrl, 'JPEG', imgX, y, imgW, imgH);
            }
            y += imgH + 5;
          }

          y += 5;
          y += 5;
        }
      }

      // ═══════════════════════════════════════════════════════════════════════
      // LAST PAGE: End of Report
      // ═══════════════════════════════════════════════════════════════════════
      newPage();
      doc.setFontSize(20);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...PDF_COLORS.titleBlue);
      doc.text(t.endReport, pageW / 2, pageH / 2, { align: 'center' });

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
  };

  const handleDownloadPDF = async () => {
    // Prefer the freshly generated blob from the current session.
    if (pdfBlobUrl) {
      // Open PDF in a new browser tab so clicks on links inside (e.g. Google Maps)
      // navigate that tab — not the main app tab
      window.open(pdfBlobUrl, '_blank');
      return;
    }
    // Otherwise download a PREVIOUSLY generated report persisted in Supabase.
    // The `reports` bucket is PRIVATE → use a signed URL instead of a public one.
    if (previousReportPath) {
      const { data } = await supabase.storage
        .from('reports')
        .createSignedUrl(previousReportPath, 3600);
      if (data?.signedUrl) {
        window.open(data.signedUrl, '_blank');
        return;
      }
    }
    // Last-resort fallback: a blob cached in IndexedDB for this inspection.
    try {
      const blob = await getPdfBlob(inspectionId);
      if (blob) window.open(URL.createObjectURL(blob), '_blank');
    } catch { /* ignore */ }
  };

  const handleDownloadCSV = async () => {
    setIsGeneratingXlsx(true);
    try {
      const blob = await generateXLSX(defects, windFarmName, turbineName, includeDetails);
      // Save XLSX to IndexedDB for retrieval from CampaignResults
      if (blob) {
        try { await savePdfBlob(`xlsx-${inspectionId}`, blob); } catch { /* ignore */ }
      }
    } finally {
      setIsGeneratingXlsx(false);
    }
  };

  if (!open) return null;

  const wrapperContent = (
    <div style={inline ? { padding: 20 } : panelStyle} onClick={(e) => e.stopPropagation()}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={panelTitleStyle}>Filter defects and export to PDF &amp; XLSX</h3>
        {!inline && <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: '#666', padding: 4 }}>&times;</button>}
      </div>

        {/* Language select */}
        <div style={fieldRowStyle}>
          <label style={fieldLabelStyle}>Language</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'en' | 'es')}
            style={selectStyle}
          >
            <option value="en">English</option>
            <option value="es">Español</option>
          </select>
        </div>

        {/* Include details switch */}
        <div
          style={switchRowStyle}
          onClick={() => setIncludeDetails(!includeDetails)}
          role="switch"
          aria-checked={includeDetails}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setIncludeDetails(!includeDetails);
            }
          }}
        >
          <div style={{ ...switchTrackStyle, backgroundColor: includeDetails ? '#5A8F5A' : '#CCC' }}>
            <div style={{ ...switchThumbStyle, left: includeDetails ? '18px' : '2px' }} />
          </div>
          <span style={switchLabelStyle}>Include defects details and photos</span>
        </div>

        {/* Resolved status accordion */}
        <div style={accordionStyle}>
          <div style={accordionHeaderStyle} onClick={() => setResolvedOpen(!resolvedOpen)}>
            <span style={accordionTitleStyle}>Resolved status</span>
            {resolvedOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </div>
          {resolvedOpen && (
            <div style={accordionContentStyle}>
              <div style={buttonGroupStyle}>
                {(['all', 'resolved', 'unresolved'] as const).map((value) => (
                  <button
                    key={value}
                    style={{
                      ...groupBtnStyle,
                      ...(resolvedFilter === value ? groupBtnActiveStyle : {}),
                    }}
                    onClick={() => setResolvedFilter(value)}
                  >
                    {value === 'all' ? 'All' : value === 'resolved' ? 'Only resolved' : 'Only unresolved'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Category accordion */}
        <div style={accordionStyle}>
          <div style={accordionHeaderStyle} onClick={() => setCategoryOpen(!categoryOpen)}>
            <span style={accordionTitleStyle}>Category</span>
            {categoryOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </div>
          {categoryOpen && (
            <div style={accordionContentStyle}>
              <div style={categoryRowStyle}>
                {[1, 2, 3, 4, 5].map((cat) => {
                  const count = categoryCounts[cat] || 0;
                  const disabled = count === 0;
                  const checked = selectedCategories.has(cat);
                  return (
                    <label
                      key={cat}
                      style={{
                        ...categoryLabelStyle,
                        opacity: disabled ? 0.4 : 1,
                        cursor: disabled ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked && !disabled}
                        disabled={disabled}
                        onChange={() => !disabled && toggleCategory(cat)}
                        style={checkboxStyle}
                      />
                      <span>{cat}</span>
                      <span style={categoryCountStyle}>({count})</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Type accordion */}
        <div style={accordionStyle}>
          <div style={accordionHeaderStyle} onClick={() => setTypeOpen(!typeOpen)}>
            <span style={accordionTitleStyle}>Type</span>
            {typeOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </div>
          {typeOpen && (
            <div style={accordionContentStyle}>
              <div style={typeGridStyle}>
                {availableTypes.map((type) => (
                  <label key={type} style={typeLabelStyle}>
                    <input
                      type="checkbox"
                      checked={selectedTypes.has(type)}
                      onChange={() => toggleType(type)}
                      style={checkboxStyle}
                    />
                    <span style={typeTextStyle}>{type}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* PDF Section */}
        <div style={sectionDividerStyle}>
          <span style={sectionDividerTextStyle}>PDF</span>
        </div>

        {generateError && <div style={errorStyle}>{generateError}</div>}

        <div style={actionRowStyle}>
          <button
            style={generatePdfBtnStyle}
            onClick={handleGeneratePDF}
            disabled={isGenerating}
          >
            {isGenerating ? (
              <>
                <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                Generating...
              </>
            ) : (
              <>
                <FileDown size={14} />
                Generate PDF
              </>
            )}
          </button>

          {(pdfBlobUrl || previousReportPath) && (
            <button style={downloadPdfBtnStyle} onClick={handleDownloadPDF}>
              <Download size={14} />
              PDF
            </button>
          )}
        </div>

        {lastGeneratedAt && (
          <p style={reportInfoStyle}>
            Last generated on {lastGeneratedAt}
          </p>
        )}

        {/* XLSX Section */}
        <div style={sectionDividerStyle}>
          <span style={sectionDividerTextStyle}>XLSX</span>
        </div>

        <div style={actionRowStyle}>
          <button style={downloadCsvBtnStyle} onClick={handleDownloadCSV} disabled={isGeneratingXlsx}>
            {isGeneratingXlsx ? (
              <>
                <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                Generating...
              </>
            ) : (
              <>
                <Download size={14} />
                XLSX
              </>
            )}
          </button>
        </div>
        <p style={csvNoteStyle}>Filters do not apply to XLSX</p>
      </div>
  );
  
  if (inline) return wrapperContent;

  return (
    <>
      {wrapperContent}
    </>
  );
}

