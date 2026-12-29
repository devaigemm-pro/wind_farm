import type { jsPDF as JsPDF } from 'jspdf';

// ─── PDF Color constants ─────────────────────────────────────────────────────
export const PDF_COLORS = {
  coverBg: [90, 143, 90] as [number, number, number],      // #5A8F5A green
  titleBlue: [90, 143, 90] as [number, number, number],    // #5A8F5A
  green: [90, 143, 90] as [number, number, number],        // #5A8F5A
  orange: [90, 143, 90] as [number, number, number],       // #5A8F5A
  white: [255, 255, 255] as [number, number, number],
  darkText: [30, 30, 30] as [number, number, number],
  mutedText: [120, 120, 120] as [number, number, number],
  border: [200, 200, 200] as [number, number, number],
  tableHeaderGray: [90, 143, 90] as [number, number, number], // #5A8F5A for table headers
  lightBg: [245, 247, 250] as [number, number, number],   // Light gray bg
  // Category colors (severity)
  cat5: [220, 38, 38] as [number, number, number],
  cat4: [249, 115, 22] as [number, number, number],
  cat3: [234, 179, 8] as [number, number, number],
  cat2: [8, 145, 178] as [number, number, number],
  cat1: [16, 185, 129] as [number, number, number],
  lightGray: [245, 247, 250] as [number, number, number],
  headerGray: [80, 80, 80] as [number, number, number],
};

export function catColor(cat: number): [number, number, number] {
  switch (cat) {
    case 5: return PDF_COLORS.cat5;
    case 4: return PDF_COLORS.cat4;
    case 3: return PDF_COLORS.cat3;
    case 2: return PDF_COLORS.cat2;
    case 1: return PDF_COLORS.cat1;
    default: return PDF_COLORS.mutedText;
  }
}

// ─── PDF Graphic Helper Types ────────────────────────────────────────────────
export interface BladeDefectMarker {
  side: string;
  distanceFromRoot: number;
  cat: number;
  displayId?: string;
}

// ─── drawBladeDiagram ────────────────────────────────────────────────────────
// Draws a blade diagram with 4 vertical sections (PS, LE, SS, TE),
// a meter scale on the left, and defect markers as colored circles.
export function drawBladeDiagram(
  doc: JsPDF,
  x: number,
  y: number,
  width: number,
  height: number,
  bladeLength: number,
  defects: BladeDefectMarker[],
  bladeLabel: string,
) {
  const sections = ['PS', 'LE', 'SS', 'TE'];
  const scaleMarginLeft = 12; // space for scale labels
  const labelMarginTop = 8; // space for section labels
  const diagramX = x + scaleMarginLeft;
  const diagramY = y + labelMarginTop;
  const diagramW = width - scaleMarginLeft;
  const diagramH = height - labelMarginTop;
  const sectionGap = 2;
  const sectionW = (diagramW - sectionGap * (sections.length - 1)) / sections.length;

  // Blade label above
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...PDF_COLORS.titleBlue);
  doc.text(bladeLabel, x + width / 2, y, { align: 'center' });

  // Section labels
  doc.setFontSize(6);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...PDF_COLORS.darkText);
  for (let i = 0; i < sections.length; i++) {
    const sx = diagramX + i * (sectionW + sectionGap) + sectionW / 2;
    doc.text(sections[i]!, sx, diagramY - 1, { align: 'center' });
  }

  // Draw section rectangles
  doc.setFillColor(232, 232, 232); // #E8E8E8
  doc.setDrawColor(200, 200, 200);
  for (let i = 0; i < sections.length; i++) {
    const sx = diagramX + i * (sectionW + sectionGap);
    doc.roundedRect(sx, diagramY, sectionW, diagramH, 1.5, 1.5, 'FD');
  }

  // Meter scale on the left
  doc.setFontSize(5);
  doc.setTextColor(...PDF_COLORS.mutedText);
  doc.setDrawColor(180, 180, 180);
  const steps = Math.min(Math.ceil(bladeLength / 5), 10); // show scale marks every ~5m, max 10
  const stepSize = bladeLength / steps;
  for (let i = 0; i <= steps; i++) {
    const meters = Math.round(i * stepSize);
    const sy = diagramY + (i / steps) * diagramH;
    doc.text(`${meters}m`, x, sy + 1.5, { align: 'left' });
    // Dashed line (draw dots)
    doc.setLineDashPattern([0.5, 1], 0);
    doc.line(diagramX, sy, diagramX + diagramW, sy);
  }
  doc.setLineDashPattern([], 0);

  // Defect markers
  const sideToIdx: Record<string, number> = { PS: 0, LE: 1, SS: 2, TE: 3 };
  const markerRadius = Math.min(sectionW * 0.35, 2);
  for (const d of defects) {
    const sIdx = sideToIdx[d.side] ?? 1; // default to LE
    const cx = diagramX + sIdx * (sectionW + sectionGap) + sectionW / 2;
    const cy = diagramY + (d.distanceFromRoot / bladeLength) * diagramH;
    const color = catColor(d.cat);
    doc.setFillColor(...color);
    doc.setDrawColor(...color);
    doc.circle(cx, cy, markerRadius, 'F');
  }
}

// ─── drawDonutChart ──────────────────────────────────────────────────────────
// Draws a donut chart using arcs approximated with line segments.
export function drawDonutChart(
  doc: JsPDF,
  centerX: number,
  centerY: number,
  outerRadius: number,
  innerRadius: number,
  percentage: number,
  label: string,
  color: [number, number, number],
) {
  // Draw background ring (gray)
  drawArc(doc, centerX, centerY, outerRadius, innerRadius, 0, 360, [220, 220, 220]);
  // Draw active segment
  if (percentage > 0) {
    const endAngle = (percentage / 100) * 360;
    drawArc(doc, centerX, centerY, outerRadius, innerRadius, -90, -90 + endAngle, color);
  }
  // Center label
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...PDF_COLORS.darkText);
  doc.text(label, centerX, centerY - 1, { align: 'center' });
  doc.setFontSize(9);
  doc.text(`${Math.round(percentage)}%`, centerX, centerY + 4, { align: 'center' });
}

export function drawArc(
  doc: JsPDF,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startDeg: number,
  endDeg: number,
  color: [number, number, number],
) {
  // Guard against degenerate cases
  if (startDeg === endDeg || isNaN(startDeg) || isNaN(endDeg)) return;
  if (!isFinite(startDeg) || !isFinite(endDeg)) return;

  doc.setFillColor(...color);
  doc.setDrawColor(...color);

  // Use fewer segments to avoid jsPDF stack overflow with large polygons
  const segments = 24;
  const startRad = (startDeg * Math.PI) / 180;
  const endRad = (endDeg * Math.PI) / 180;
  const step = (endRad - startRad) / segments;

  // Build outer points
  const outerPoints: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const angle = startRad + i * step;
    outerPoints.push([cx + outerR * Math.cos(angle), cy + outerR * Math.sin(angle)]);
  }
  // Build inner points (reversed)
  const innerPoints: [number, number][] = [];
  for (let i = segments; i >= 0; i--) {
    const angle = startRad + i * step;
    innerPoints.push([cx + innerR * Math.cos(angle), cy + innerR * Math.sin(angle)]);
  }

  const allPoints = [...outerPoints, ...innerPoints];
  if (allPoints.length < 3) return;

  // Build moves array for doc.lines
  const startPoint = allPoints[0]!;
  const moves: [number, number][] = [];
  for (let i = 1; i < allPoints.length; i++) {
    moves.push([allPoints[i]![0] - allPoints[i - 1]![0], allPoints[i]![1] - allPoints[i - 1]![1]]);
  }
  // Close the shape
  moves.push([startPoint[0] - allPoints[allPoints.length - 1]![0], startPoint[1] - allPoints[allPoints.length - 1]![1]]);

  doc.lines(moves, startPoint[0], startPoint[1], [1, 1], 'F', true);
}

// ─── drawMapPlaceholder ──────────────────────────────────────────────────────
// Draws a placeholder map rectangle with location marker and coordinates
export function drawMapPlaceholder(
  doc: JsPDF,
  x: number,
  y: number,
  width: number,
  height: number,
  windFarmName: string,
  coords: { lat: number; lon: number } | null,
) {
  // Background
  doc.setFillColor(235, 242, 248);
  doc.setDrawColor(...PDF_COLORS.border);
  doc.roundedRect(x, y, width, height, 2, 2, 'FD');

  // Grid lines to simulate map
  doc.setDrawColor(210, 225, 235);
  doc.setLineDashPattern([1, 2], 0);
  const gridSpacing = 10;
  for (let gx = x + gridSpacing; gx < x + width; gx += gridSpacing) {
    doc.line(gx, y, gx, y + height);
  }
  for (let gy = y + gridSpacing; gy < y + height; gy += gridSpacing) {
    doc.line(x, gy, x + width, gy);
  }
  doc.setLineDashPattern([], 0);

  // Location marker in center
  const markerX = x + width / 2;
  const markerY = y + height / 2 - 5;
  // Pin body (teardrop shape via circle + triangle)
  doc.setFillColor(44, 124, 181); // blue marker
  doc.setDrawColor(44, 124, 181);
  doc.circle(markerX, markerY, 4, 'F');
  // Small triangle below the circle to form pin point
  const triPoints: [number, number][] = [
    [markerX - 2.5, markerY + 2],
    [markerX + 2.5, markerY + 2],
    [markerX, markerY + 7],
  ];
  const triMoves: [number, number][] = [
    [triPoints[1]![0] - triPoints[0]![0], triPoints[1]![1] - triPoints[0]![1]],
    [triPoints[2]![0] - triPoints[1]![0], triPoints[2]![1] - triPoints[1]![1]],
    [triPoints[0]![0] - triPoints[2]![0], triPoints[0]![1] - triPoints[2]![1]],
  ];
  doc.lines(triMoves, triPoints[0]![0], triPoints[0]![1], [1, 1], 'F', true);
  // White dot in center of pin
  doc.setFillColor(255, 255, 255);
  doc.circle(markerX, markerY, 1.5, 'F');

  // Wind farm name
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...PDF_COLORS.darkText);
  doc.text(windFarmName, x + width / 2, y + height - 14, { align: 'center' });

  // Coordinates
  if (coords) {
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...PDF_COLORS.mutedText);
    doc.text(`${coords.lat.toFixed(5)}, ${coords.lon.toFixed(5)}`, x + width / 2, y + height - 8, { align: 'center' });
  }

  // Clickable link to Google Maps over the entire map area
  if (coords) {
    const googleMapsUrl = `https://www.google.com/maps?q=${coords.lat},${coords.lon}`;
    doc.link(x, y, width, height, { url: googleMapsUrl });
  }
}

