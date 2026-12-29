import { PDF_COLORS, catColor, drawBladeDiagram, drawDonutChart } from '../pdfDrawing';
import type { InspectionPdfContext, JsPDFWithAutoTable } from './context';

export async function renderExecutiveSummary(pdf: InspectionPdfContext): Promise<void> {
  const { bladeLetters, blades, bladeLength, filtered, t, autoTable, bladePng, doc, margin, contentW, sectionTitle, subTitle, newPage } = pdf;
  // ═══════════════════════════════════════════════════════════════════════
  // PAGE 3: 1. Executive Summary - 1.1 Defect Summary
  // ═══════════════════════════════════════════════════════════════════════
  newPage();
  let y = 28;
  y = sectionTitle(t.execSummary, y);
  y = subTitle(t.defectSummary, y + 2);
  y += 4;

  // Per-blade summary table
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

  pdf.y = y;
}

export async function renderDefectAnalysis(pdf: InspectionPdfContext): Promise<void> {
  const { filtered, t, autoTable, doc, margin, contentW, subTitle, newPage, bladeLetters } = pdf;
  // ═══════════════════════════════════════════════════════════════════════
  // PAGE 4: 1.2 Defect Analysis
  // ═══════════════════════════════════════════════════════════════════════
  newPage();
  let y = 28;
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

  pdf.y = y;
}
