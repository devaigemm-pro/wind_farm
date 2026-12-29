import { PDF_COLORS } from '../pdfDrawing';
import { renderLogoPng } from '../exportAssets';
import { type InspectionPdfContext } from './context';

export async function renderCover(pdf: InspectionPdfContext): Promise<void> {
  const { turbineName, windFarmName, t, doc, pageW, pageH, margin, dateStr } = pdf;
  // ═══════════════════════════════════════════════════════════════════════
  // PAGE 1: Cover
  // ═══════════════════════════════════════════════════════════════════════
  pdf.pageNum = 1;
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

}

export async function renderToc(pdf: InspectionPdfContext): Promise<void> {
  const { language, t, doc, pageW, margin, sectionTitle, newPage } = pdf;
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

  pdf.y = y;
}
