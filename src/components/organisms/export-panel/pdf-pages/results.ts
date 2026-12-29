import { PDF_COLORS, catColor, drawBladeDiagram } from '../pdfDrawing';
import type { InspectionPdfContext, JsPDFWithAutoTable } from './context';

export async function renderResultsByBlade(pdf: InspectionPdfContext): Promise<void> {
  const { inspectionId, defects, bladeLength, windFarmId, turbineId, language, filtered, t, autoTable, bladePng, appBaseUrl, doc, pageH, margin, bladeSerials, sectionTitle, subTitle, newPage, bladeLetters } = pdf;
  // ═══════════════════════════════════════════════════════════════════════
  // PAGES 8+: 5. Results by Blade
  // ═══════════════════════════════════════════════════════════════════════
  newPage();
  let y = 28;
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

  pdf.y = y;
}
