import { supabase } from '@/lib/supabase';
import { runPool } from '@/services/pdfImageSession';
import { PDF_COLORS, catColor } from '../pdfDrawing';
import { type ImageWithDims, loadImageAsBase64 } from '../exportAssets';
import type { InspectionPdfContext, JsPDFWithAutoTable } from './context';

export async function renderDefectDetails(pdf: InspectionPdfContext): Promise<void> {
  const { inspectionId, bladeLength, windFarmId, turbineId, language, includeDetails, filtered, t, autoTable, bladePng, appBaseUrl, doc, pageW, pageH, margin, contentW, newPage } = pdf;
  let y = pdf.y;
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
            const { data: photos } = await supabase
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
  pdf.y = y;
}
