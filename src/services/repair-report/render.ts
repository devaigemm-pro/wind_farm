import { jsPDF } from 'jspdf';
import autoTable, { type CellHookData } from 'jspdf-autotable';
import { type DefectForPdf, type JsPDFWithAutoTable, type RGB, type RepairPdfContext, type RepairPhotoForPdf } from './types';
import { BLADE_LABELS, CATEGORY_COLORS, COLOR_BLOCK_LABEL_BG, COLOR_BLOCK_LABEL_TEXT, COLOR_BLOCK_VALUE_BG, COLOR_COVER_BG, COLOR_HEADER_TABLE, COLOR_PRIMARY, MARGIN, NA, PAGE_HEIGHT, PAGE_WIDTH, categoryColor, composeDefectName, formatDateBlock, formatDateES, formatDateShortCL, hexToRgb, sideMarks } from './shared';
import { loadImageAsBase64 } from './cache';
import { byReportOrder } from './fetchData';

// Cover image is expensive to build; cache the promise for the session and allow a retry on failure.
let coverCache: Promise<string | null> | null = null;
export function warmCover(): Promise<string | null> {
  coverCache ??= buildCoverBase64();
  return coverCache;
}
export function resetCover(): void {
  coverCache = null;
}

export function addSectionTitle(doc: jsPDF, title: string, y: number): number {
  const [r, g, b] = hexToRgb(COLOR_PRIMARY);
  doc.setTextColor(r, g, b);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(title, MARGIN, y);
  doc.setTextColor(0, 0, 0);
  return y + 8;
}

/**
 * Cover page (page 1). Ported EXACTLY from the inspection cover in
 * ExportPanel.tsx (handleGeneratePDF → "PAGE 1: Cover"), so the repair cover is
 * faithful to the real inspection cover, with two differences:
 *   - the hero image is `/repairs.png` instead of `/portada.png`
 *   - the title's second line is "Informe de Reparación"
 *
 * Layout: full-page hero image with the green overlay (rgba(90,143,90,0.55))
 * baked into a canvas → CORE Insight logo (core-insight-logo.png) top-left →
 * two-line right-aligned white title (30pt bold) in the lower half →
 * right-aligned white subtitles (14pt: wind farm, turbine, repair date) →
 * two-column white footer (no white band, no environmental note).
 *
 * All subtitle data comes from BD (windFarmName / turbineName / repair date).
 */
/** /repairs.png with the green overlay baked in (JPEG data URL), or null. */
export async function buildCoverBase64(): Promise<string | null> {
  const heroImg = new Image();
  heroImg.crossOrigin = 'anonymous';
  const heroLoaded = await new Promise<boolean>((resolve) => {
    heroImg.onload = () => resolve(true);
    heroImg.onerror = () => resolve(false);
    heroImg.src = '/repairs.png';
  });
  if (!heroLoaded || heroImg.naturalWidth === 0) return null;
  const canvas = document.createElement('canvas');
  canvas.width = heroImg.naturalWidth;
  canvas.height = heroImg.naturalHeight;
  const cctx = canvas.getContext('2d')!;
  // Draw the original image, then bake the green overlay on top.
  cctx.drawImage(heroImg, 0, 0);
  cctx.fillStyle = 'rgba(90, 143, 90, 0.55)';
  cctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.92);
}

export async function renderCoverPage(doc: jsPDF, ctx: RepairPdfContext) {
  // Local constants matching ExportPanel for pixel-faithful fidelity.
  const pageW = PAGE_WIDTH; // 210
  const pageH = PAGE_HEIGHT; // 297
  const margin = 20; // ExportPanel uses 20 on the cover (not MARGIN=14)

  // 1) Full-page hero image with the green overlay BAKED into a canvas
  //    (same approach as inspection: no GState, no opaque top band).
  let coverImageLoaded = false;
  try {
    const coverBase64 = await warmCover();
    if (coverBase64) {
      doc.addImage(coverBase64, 'JPEG', 0, 0, pageW, pageH);
      coverImageLoaded = true;
    } else {
      resetCover(); // retry next time
    }
  } catch (e) {
    resetCover();
    console.warn('[repairReportPdf] Could not load repairs.png:', e);
  }
  if (!coverImageLoaded) {
    // Fallback: solid green rectangle (top 70% of the page).
    const [r, g, b] = hexToRgb(COLOR_COVER_BG);
    doc.setFillColor(r, g, b);
    doc.rect(0, 0, pageW, pageH * 0.7, 'F');
  }

  // 2) CORE Insight logo (core-insight-logo.png) in the top-left corner.
  try {
    const resp = await fetch('/core-insight-logo.png');
    if (resp.ok) {
      const arrayBuffer = await resp.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]!);
      }
      const logoBase64 = 'data:image/png;base64,' + btoa(binary);
      doc.addImage(logoBase64, 'PNG', margin, 15, 60, 20);
    }
  } catch (e) {
    console.warn('[repairReportPdf] Could not load core-insight-logo.png:', e);
  }

  // 3) Title — two lines, right-aligned, 30pt bold white, in the lower half.
  doc.setFontSize(30);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  const titleLines = ['Palas de turbina eólica', 'Informe de Reparación'];
  let titleY = pageH * 0.73;
  for (const line of titleLines) {
    doc.text(line, pageW - margin, titleY, { align: 'right' });
    titleY += 11;
  }

  // 4) Subtitles — right-aligned, 14pt white: wind farm, turbine, repair date.
  const repairDateSource = ctx.repairCompletedAt || ctx.repairStartedAt || ctx.createdAt;
  const dateStr = formatDateShortCL(repairDateSource);

  doc.setFontSize(14);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(255, 255, 255);
  doc.text(ctx.windFarmName, pageW - margin, titleY + 6, { align: 'right' });
  doc.text(`Turbina: ${ctx.turbineName}`, pageW - margin, titleY + 14, { align: 'right' });
  doc.text(dateStr, pageW - margin, titleY + 22, { align: 'right' });

  // 5) Footer — two columns, white text, no white band, no environmental note.
  const footerStartY = pageH - 15;
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(255, 255, 255);
  doc.text('Generado por', margin + 10, footerStartY);
  // Same value as the "Informe realizado por" field (the authenticated user who
  // generates the PDF), not the wind farm name.
  doc.text(ctx.reportedBy, margin + 10, footerStartY + 5);
  doc.text('Con tecnología', pageW - margin - 10, footerStartY, { align: 'right' });
  doc.text('CORE Insight', pageW - margin - 10, footerStartY + 5, { align: 'right' });

  doc.setTextColor(0, 0, 0);
}

export function renderGeneralData(doc: jsPDF, ctx: RepairPdfContext): number {
  // General data starts on its own page (page 2), after the cover.
  doc.addPage();

  // Section band header.
  const [r, g, b] = hexToRgb(COLOR_PRIMARY);
  doc.setFillColor(r, g, b);
  doc.rect(0, 0, PAGE_WIDTH, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('INFORME DE REPARACIÓN, REALIZADA', PAGE_WIDTH / 2, 15, { align: 'center' });
  doc.text('MEDIANTE ACCESO DE CUERDAS', PAGE_WIDTH / 2, 24, { align: 'center' });
  doc.setTextColor(0, 0, 0);

  let y = 44;

  // Año — prefer repair dates from BD, fall back to campaign createdAt.
  const anioSource = ctx.repairCompletedAt || ctx.repairStartedAt || ctx.createdAt;
  const anioReporte = anioSource ? String(new Date(anioSource).getFullYear()) : NA;

  // Palas en reparación — SERIAL NUMBERS of the blades involved (not the position).
  // Prefer the blades that have defects being repaired; fall back to all turbine
  // blades. Uses serial_number; if a serial is null, falls back to its position.
  const defectBladePositions = new Set(
    ctx.defects.map((d) => d.bladePosition).filter((p) => p && p > 0),
  );
  const bladesForRepair = defectBladePositions.size > 0
    ? ctx.blades.filter((bl) => defectBladePositions.has(bl.position))
    : ctx.blades;
  const bladeSerials = bladesForRepair
    .map((bl) => bl.serialNumber || `Pala ${BLADE_LABELS[bl.position] || bl.position}`)
    .filter(Boolean);
  const bladesInRepair = bladeSerials.length > 0 ? bladeSerials.join(', ') : NA;

  // "Categoría de inicio" = CATEGORY (severity) OF THE DEFECT in scope — NOT
  // repair.start_category. The report is scoped to a single defect/repair
  // (data.defectId), so ctx.defects already holds the scoped defect(s). Use the
  // first (and normally only) scoped defect's severity. NA when absent.
  const startCategoryFromDefect = ctx.defects.find((d) => d.severity != null)?.severity ?? null;

  // Estado turbina ANTES — defect type(s) + category, e.g. "Grieta (Cat 3), ...".
  const stateBefore = ctx.defects.length > 0
    ? ctx.defects
        .map((d) => {
          // Composed defect name (type + number-identifier, doc §6) + category.
          const label = composeDefectName(d.type, d.defectNumber, d.defectIdentifier);
          return d.severity != null ? `${label} (Cat ${d.severity})` : label;
        })
        .join(', ')
    : NA;

  autoTable(doc, {
    startY: y,
    head: [['Datos generales', '']],
    body: [
      ['País', ctx.country || NA],
      ['Cliente', ctx.client || NA],
      ['Planta (P.E.)', ctx.windFarmName],
      ['Año', anioReporte],
      ['Fabricante', ctx.manufacturer || NA],
      ['Tipo de turbina', ctx.turbineModel],
      ['N° de turbina', ctx.turbineName],
      ['Estado turbina antes de la reparación', stateBefore],
      ['Estado turbina después de la reparación', ctx.defects.length > 0 ? 'Defecto reparado' : NA],
      ['Pala(s) en reparación', bladesInRepair],
      ['Fecha inicio', ctx.repairStartedAt ? formatDateES(ctx.repairStartedAt) : NA],
      // Fecha fin = repair.completed_at (set by the technician app on "Finalizar
      // reparación"). When the repair isn't finished yet (null), show an explicit
      // "Reparación sin finalizar" instead of N/A.
      ['Fecha fin', ctx.repairCompletedAt ? formatDateES(ctx.repairCompletedAt) : 'Reparación sin finalizar'],
      ['Daños reparados (cantidad)', String(ctx.defects.length)],
      ['Categoría de inicio', startCategoryFromDefect != null ? `Cat ${startCategoryFromDefect}` : NA],
      ['Categoría final', ctx.finalCategory != null ? `Cat ${ctx.finalCategory}` : NA],
      ['Porcentaje de avance', ctx.progressPercent != null ? `${ctx.progressPercent}%` : NA],
      ['Informe realizado por', ctx.reportedBy],
      ['Técnico(s) a cargo', ctx.assignedTechnicianName || NA],
    ],
    theme: 'grid',
    headStyles: { fillColor: COLOR_HEADER_TABLE, textColor: [255, 255, 255], fontSize: 9, fontStyle: 'bold' },
    bodyStyles: { fontSize: 8 },
    styles: { cellPadding: 2.5 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 78 } },
    margin: { left: MARGIN, right: MARGIN },
  });

  y = (doc as JsPDFWithAutoTable).lastAutoTable?.finalY ?? y + 60;
  y += 8;

  // Blade data
  y = addSectionTitle(doc, 'Datos del Aspa', y);
  autoTable(doc, {
    startY: y,
    head: [['Campo', 'Valor']],
    body: [
      ['Largo', ctx.blades[0]?.lengthMeters != null ? `${ctx.blades[0]!.lengthMeters} m` : NA],
      ['Color', ctx.bladeColor || NA],
      ['Serie Pala A', ctx.blades.find((b) => b.position === 1)?.serialNumber || NA],
      ['Serie Pala B', ctx.blades.find((b) => b.position === 2)?.serialNumber || NA],
      ['Serie Pala C', ctx.blades.find((b) => b.position === 3)?.serialNumber || NA],
    ],
    theme: 'grid',
    headStyles: { fillColor: COLOR_HEADER_TABLE, textColor: [255, 255, 255], fontSize: 9, fontStyle: 'bold' },
    bodyStyles: { fontSize: 8 },
    styles: { cellPadding: 2.5 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 } },
    margin: { left: MARGIN, right: MARGIN },
  });


  // Findings — on its own page (page 3), starting clean at the top.
  doc.addPage();
  y = 28;
  y = addSectionTitle(doc, 'Hallazgos', y);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const findings = ctx.defects.length > 0
    ? `Se identificaron ${ctx.defects.length} daño(s) a reparar en la turbina ${ctx.turbineName}.`
    : 'Sin hallazgos registrados.';
  const findingsLines = doc.splitTextToSize(findings, PAGE_WIDTH - 2 * MARGIN);
  doc.text(findingsLines, MARGIN, y);
  // Advance y past the findings text so "Diseño de la pala" can be drawn
  // right below it on the SAME page.
  y += Array.isArray(findingsLines) ? findingsLines.length * 5 : 5;
  // NOTE: "Diseño de la pala" now renders on this same page (page 3), below
  // the findings text (renderBladeDesignPage receives this y). "Categorización
  // de Daños" still follows on its own page (renderDamageCategorizationPage).
  return y;
}

/**
 * "Categorización de Daños" table — replicates the inspection report
 * categorization table. Rendered on its own page right AFTER the dedicated
 * "Diseño de la pala" page (order: datos generales → Diseño de la pala →
 * Categorización de Daños).
 */
export function renderDamageCategorizationPage(doc: jsPDF) {
  doc.addPage();
  const y = addSectionTitle(doc, 'Categorización de Daños', 28);

  const catRows: string[][] = [
    ['1', 'Cosmetica', 'Daño superficial sin impacto estructural', 'Turbina continua en operación. Sin acción requerida.'],
    ['2', 'Menor', 'Daño menor con bajo riesgo', 'Turbina continua en operación. Planificar solo si hay otros daños a reparar. En caso de no realizar reparación, monitorear anualmente.'],
    ['3', 'Moderada', 'Daño menor, sin compromiso estructural.', 'Turbina continua en operación. Planificar reparacion de daños en los proximos 3 meses. En caso de no realizar reparación, monitorear cada 3 meses.'],
    ['4', 'Mayor', 'Daño significativo sin compromiso de operación de la turbina durante los proximos 3 meses. Requiere pronta atención.', 'Turbina continua en operación. Requiere soporte tecnico especializado de palas y planificar reparacion de daños inmediata. En caso de no realizar reparacion, monitorear mensualmente.'],
    ['5', 'Critico', 'Daño severo que requiere accion inmediata.', 'Detener inmediata el Aerogenerador. ¡Seguridad no garantizada! Reparación urgente.'],
  ];

  autoTable(doc, {
    startY: y,
    head: [['Cat', 'Severidad', 'Tipo de daño', 'Acción requerida']],
    body: catRows,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [160, 160, 160], textColor: 255, fontStyle: 'bold' },
    bodyStyles: { textColor: [0, 0, 0] },
    margin: { left: MARGIN, right: MARGIN },
    didParseCell: (data: CellHookData) => {
      if (data.section === 'body') {
        const rawRow = data.row.raw as unknown as unknown[];
        const catNum = parseInt(rawRow[0] as string, 10);
        // Row colors (teal 1-2, amber 3, orange 4, red 5) — shared constant.
        if (CATEGORY_COLORS[catNum]) {
          data.cell.styles.fillColor = CATEGORY_COLORS[catNum];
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
  });
}

/**
 * "Diseño de la pala" — the blade definitions diagram from the static asset
 * public/blade_design.png, drawn BELOW `startY` on the current page (same page
 * as "Hallazgos"). Centered horizontally and within the remaining vertical
 * space, aspect ratio preserved. Fallback: no-op if the image fails to load.
 */
export async function renderBladeDesignPage(doc: jsPDF, startY: number) {
  const titleY = addSectionTitle(doc, 'Diseño de la pala', startY);
  const base64 = await loadImageAsBase64(`${window.location.origin}/blade_design.png`);
  if (!base64) return;
  try {
    const availW = PAGE_WIDTH - 2 * MARGIN;
    const availH = PAGE_HEIGHT - titleY - MARGIN;
    let drawW = availW;
    let drawH = availH;
    const props = doc.getImageProperties(base64);
    if (props && props.width && props.height) {
      const ratio = props.width / props.height;
      drawH = drawW / ratio;
      if (drawH > availH) {
        drawH = availH;
        drawW = drawH * ratio;
      }
    }
    const x = (PAGE_WIDTH - drawW) / 2;
    // Place the image RIGHT BELOW the title (small gap), not vertically centered
    // in the remaining space — centering left a big empty gap under the title.
    const y = titleY + 4;
    doc.addImage(base64, 'PNG', x, y, drawW, drawH);
  } catch {
    // leave the space blank if the image can't be drawn
  }
}

/**
 * Renders the detail table for a single photo block, replicating the client's
 * HG Windtec image: 4-column label/value grid built with autoTable colSpans and
 * per-cell fill colors (labels gray, values white). Every value comes from BD.
 * Returns the finalY after the table.
 */
export function renderBlockTable(
  doc: jsPDF,
  startY: number,
  defect: DefectForPdf | null,
  photo: RepairPhotoForPdf,
  bladeLabel: string,
  failureZ: { z1: number | null; z2: number | null } | null,
): number {
  // Prefer the defect date context; fall back to captured/completed dates (BD).
  const fecha = formatDateBlock(photo.capturedAt || photo.repairCompletedAt);
  const serie = defect?.bladeSerial || '';
  const turbina = photo.turbineName || '';
  const marks = sideMarks(defect?.side || photo.bladeSide);
  const ancho = defect?.widthCm != null ? `${defect.widthCm}mm` : '';
  const descripcion = photo.stageLabel || '';

  // Z1/Z2 come from the analisis_falla stage (BD). Empty when not entered.
  const z1 = failureZ?.z1 ?? null;
  const z2 = failureZ?.z2 ?? null;
  const z1Str = z1 != null ? `${z1}mm` : '';
  const z2Str = z2 != null ? `${z2}mm` : '';
  // Largo = |z1 - z2| (the span between both Z marks). Only when both present.
  const largo = z1 != null && z2 != null ? `${Math.abs(z1 - z2)}mm` : '';
  // Ubicación del daño = (z1 + z2) / 2 (midpoint between both Z marks).
  const ubicacionDanio = z1 != null && z2 != null ? `${(z1 + z2) / 2}mm` : '';

  // autoTable cell type: [text, fill]. Labels use gray bg + bold black; values
  // use white bg. Fields with no BD data render as '' (empty), never invented.
  const labelStyle = { fillColor: COLOR_BLOCK_LABEL_BG, textColor: COLOR_BLOCK_LABEL_TEXT, fontStyle: 'bold' as const };
  const valueStyle = { fillColor: COLOR_BLOCK_VALUE_BG, textColor: [0, 0, 0] as RGB };

  const L = (text: string) => ({ content: text, styles: labelStyle });
  const V = (text: string) => ({ content: text, styles: valueStyle });

  const colW = (PAGE_WIDTH - 2 * MARGIN) / 4;
  autoTable(doc, {
    startY,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2, lineColor: [180, 180, 180], lineWidth: 0.2, halign: 'center', valign: 'middle' },
    columnStyles: {
      0: { cellWidth: colW },
      1: { cellWidth: colW },
      2: { cellWidth: colW },
      3: { cellWidth: colW },
    },
    margin: { left: MARGIN, right: MARGIN },
    body: [
      // Row 1 — labels
      [L('Fecha:'), L('Número de aspa:'), L('Serie del Aspa:'), L('Turbina:')],
      // Row 1 — values
      [V(fecha), V(`Pala ${bladeLabel}`), V(serie), V(turbina)],
      // Row 2 — labels
      [L('Lado de Alta (PS):'), L('Lado de Baja (SS):'), L('B. Ataque (LE):'), L('B. Salida (TE):')],
      // Row 2 — values (X marks from BD side; others empty)
      [V(marks.ladoAlta), V(marks.ladoBaja), V(marks.bAtaque), V(marks.bSalida)],
      // Row 3 — labels
      [L('Z1:'), L('Largo:'), L('Z2:'), L('Ubicación del daño:')],
      // Row 3 — values (Z1/Z2 from analisis_falla; largo = (z1+z2)/2; ubicación = distance_from_root)
      [V(z1Str), V(largo), V(z2Str), V(ubicacionDanio)],
      // Row 4 — labels
      [L('Ancho:'), L('BA2:'), { content: 'Reparación:', colSpan: 2, styles: labelStyle }],
      // Row 4 — values (BA2 empty; Reparación default 'Externa' per client example)
      [V(ancho), V(''), { content: 'Externa', colSpan: 2, styles: valueStyle }],
      // Descripción — full-width label centered, then full-width value centered = stage_label
      [{ content: 'Descripción:', colSpan: 4, styles: { ...labelStyle, halign: 'center' as const } }],
      [{ content: descripcion, colSpan: 4, styles: { ...valueStyle, halign: 'center' as const } }],
    ],
  });

  return (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? startY + 60;
}

/**
 * Renders one blade separator page, then one BLOCK PER SELECTED PHOTO
 * (each on its own page): bicolor header + detail table + one large photo.
 * Damage index (#n) = the defect's index within the blade.
 */
export async function renderBladeSection(doc: jsPDF, ctx: RepairPdfContext, bladePosition: number) {
  const label = BLADE_LABELS[bladePosition] || String(bladePosition);
  const bladeDefects = ctx.defects.filter((d) => d.bladePosition === bladePosition);

  // Photos of this blade = photos whose defect belongs to this blade position.
  const bladeDefectIds = new Set(bladeDefects.map((d) => d.id));
  const bladePhotos = ctx.photos
    .filter((p) => p.defectId != null && bladeDefectIds.has(p.defectId))
    .sort((a, b) => a.stageOrder - b.stageOrder || byReportOrder(a, b));

  if (bladePhotos.length === 0) return;

  // Separator page
  doc.addPage();
  doc.setTextColor(...hexToRgb(COLOR_PRIMARY));
  doc.setFontSize(40);
  doc.setFont('helvetica', 'bold');
  doc.text(`PALA ${label}`, PAGE_WIDTH / 2, PAGE_HEIGHT / 2, { align: 'center' });
  doc.setTextColor(0, 0, 0);

  // Group photos by defect (in blade defect order), then render blocks.
  for (const defect of bladeDefects) {
    const photosForDefect = bladePhotos.filter((p) => p.defectId === defect.id);

    for (const photo of photosForDefect) {
      doc.addPage();

      // 1. Bicolor header row: left gray "Pala X ~ Daño #n", right orange category.
      //    The LEFT cell (long damage name) gets 65% of the width; the RIGHT cell
      //    (short "Categoría del daño: N") gets 35% so the name doesn't collide
      //    with the orange cell.
      const headerY = 20;
      const headerH = 9;
      const totalHeaderW = PAGE_WIDTH - 2 * MARGIN;
      const leftW = totalHeaderW * 0.65;
      const rightW = totalHeaderW * 0.35;
      const HEADER_PAD = 3;

      // Left cell — gray bg, black bold.
      doc.setFillColor(...COLOR_BLOCK_LABEL_BG);
      doc.rect(MARGIN, headerY, leftW, headerH, 'F');
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      // Compose the defect name (type + number-identifier, doc §6),
      // e.g. "Pala A · Grieta A27-XYZ".
      const defectName = composeDefectName(defect.type, defect.defectNumber, defect.defectIdentifier);
      const headerLeft = defectName
        ? `Pala ${label} · ${defectName}`
        : `Pala ${label}`;
      // Dynamically shrink the left font (11 → min 7) until it fits in leftW.
      let leftFontSize = 11;
      doc.setFontSize(leftFontSize);
      while (leftFontSize > 7 && doc.getTextWidth(headerLeft) > leftW - HEADER_PAD * 2) {
        leftFontSize -= 0.5;
        doc.setFontSize(leftFontSize);
      }
      doc.text(headerLeft, MARGIN + HEADER_PAD, headerY + headerH / 2 + 1.5);

      // Right cell — bg color by category (same palette as the "Categorización
      // de Daños" table), white bold. Fixed at fontSize 11.
      doc.setFillColor(...categoryColor(defect.severity));
      doc.rect(MARGIN + leftW, headerY, rightW, headerH, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(11);
      const categoria = defect.severity != null ? String(defect.severity) : '';
      doc.text(`Categoría del daño: ${categoria}`, MARGIN + leftW + HEADER_PAD, headerY + headerH / 2 + 1.5);
      doc.setTextColor(0, 0, 0);

      // 2. Detail table (4-column label/value grid). Z1/Z2 come from the photo's
      //    repair (analisis_falla stage); damage location = (z1 + z2) / 2.
      const failureZ = photo.repairId ? (ctx.failureZByRepair[photo.repairId] ?? null) : null;
      const tableY = renderBlockTable(doc, headerY + headerH, defect, photo, label, failureZ);

      // 3. One large photo, margin-to-margin, filling the lower half of the page.
      const imgTop = tableY + 6;
      const imgW = PAGE_WIDTH - 2 * MARGIN;
      const imgBottom = PAGE_HEIGHT - 16; // leave room for footer
      const imgH = Math.max(0, imgBottom - imgTop);
      if (imgH > 20) {
        const base64 = await loadImageAsBase64(photo.url);
        if (base64) {
          try {
            doc.addImage(base64, 'JPEG', MARGIN, imgTop, imgW, imgH);
          } catch {
            // skip broken image
          }
        }
      }
    }
  }
}

export function renderSignaturePage(doc: jsPDF, ctx: RepairPdfContext) {
  doc.addPage();
  let y = addSectionTitle(doc, 'Derechos de informe:', 30);
  y += 6;

  // Legal / rights text — verbatim client text. The "finalidad" (project name)
  // is DYNAMIC, sourced from the wind farm (BD).
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(40, 40, 40);
  const legal =
    `\u201CEl cliente reconoce los derechos de Propiedad Intelectual del prestador sobre todo el ` +
    `desarrollo intelectual del reporte técnico suministrado, tanto el objeto final del mismo como el ` +
    `conjunto de documentos, diagramas, fotos, tablas, esquemas y demás elementos previos que lo ` +
    `conforman. El prestador cede su desarrollo únicamente para su uso personal físico o jurídico, sin ` +
    `exclusividad, por un tiempo determinado y únicamente para llevar a cabo la siguiente finalidad ` +
    `\u201CReparación de palas en turbina eólica en Proyecto Eólico ${ctx.windFarmName}\u201D, no quedando ` +
    `permitida en ningún caso su reproducción, cesión, venta, alquiler o préstamo, comprometiéndose el ` +
    `usuario, a título enunciativo y no limitativo, a no ceder su uso parcial o total de ninguna forma, ` +
    `así como a no divulgarlo, publicarlo, ni ponerlo de ninguna otra manera a disposición de otras ` +
    `personas. El prestador garantiza al cliente que el desarrollo es absolutamente original y que ` +
    `cuenta con la totalidad de los derechos de propiedad intelectual sobre el mismo, habiendo sido ` +
    `completamente desarrollado por el prestador. Por lo que se puede garantizar que éste y las ` +
    `herramientas con las que ha sido realizado no vulneran ninguna normativa, contrato, derecho, ` +
    `interés o propiedad de terceros.\u201D`;
  const legalLines = doc.splitTextToSize(legal, PAGE_WIDTH - 2 * MARGIN);
  doc.text(legalLines, MARGIN, y, { align: 'justify', maxWidth: PAGE_WIDTH - 2 * MARGIN });
  y += legalLines.length * 5 + 40;

  const lineW = 90;
  // Uploaded signature of the document manager, drawn just above the line
  // (inside the 40 mm gap left for it). No signature uploaded → the gap stays
  // blank for a handwritten signature, as before.
  if (ctx.managerSignature) {
    try {
      const maxW = lineW;
      const maxH = 34;
      const props = doc.getImageProperties(ctx.managerSignature);
      const ratio = props.width / props.height;
      let w = maxW;
      let h = w / ratio;
      if (h > maxH) {
        h = maxH;
        w = h * ratio;
      }
      doc.addImage(ctx.managerSignature, 'JPEG', MARGIN, y - 2 - h, w, h);
    } catch {
      /* unreadable image → leave the line blank */
    }
  }
  doc.setDrawColor(60, 60, 60);
  doc.setLineWidth(0.4);
  doc.line(MARGIN, y, MARGIN + lineW, y);
  y += 6;

  // Manager name + role BELOW the line — both DYNAMIC from BD (wind_farm).
  if (ctx.managerName) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text(ctx.managerName, MARGIN, y);
    y += 5;
  }
  if (ctx.managerRole) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(90, 90, 90);
    doc.text(ctx.managerRole.toUpperCase(), MARGIN, y);
  }
  doc.setTextColor(0, 0, 0);
}

export function addFooters(doc: jsPDF, windFarmName: string) {
  const totalPages = doc.getNumberOfPages();
  const footMargin = 20; // matches ExportPanel internal footer margin
  // Page 1 is the cover (its own footer). Internal footer starts on page 2,
  // replicating the inspection report footer (ExportPanel addHeaderFooter):
  // separator line + wind farm (left) / page number (center) / CORE Insight (right).
  for (let i = 2; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(200, 200, 200);
    doc.line(footMargin, PAGE_HEIGHT - 16, PAGE_WIDTH - footMargin, PAGE_HEIGHT - 16);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120, 120, 120);
    doc.text(windFarmName, footMargin, PAGE_HEIGHT - 10);
    doc.text(`${i}`, PAGE_WIDTH / 2, PAGE_HEIGHT - 10, { align: 'center' });
    doc.text('CORE Insight', PAGE_WIDTH - footMargin, PAGE_HEIGHT - 10, { align: 'right' });
    doc.setTextColor(0, 0, 0);
  }
}

// ─── Persisted-report helpers ─────────────────────────────────────────────────
