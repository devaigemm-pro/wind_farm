import { supabase } from '@/lib/supabase';
import { PDF_COLORS, drawMapPlaceholder } from '../pdfDrawing';
import type { InspectionPdfContext, JsPDFWithAutoTable } from './context';

export async function renderTurbineInformation(pdf: InspectionPdfContext): Promise<void> {
  const { turbineName, windFarmName, blades, bladeLength, windFarmCoords, turbineId, language, filtered, t, autoTable, doc, margin, contentW, dateStr, bladeSerials, primarySerial, sectionTitle, subTitle, newPage } = pdf;
  // ═══════════════════════════════════════════════════════════════════════
  // PAGE 7: 4. Turbine Information
  // ═══════════════════════════════════════════════════════════════════════
  newPage();
  let y = 28;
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

  pdf.y = y;
}
