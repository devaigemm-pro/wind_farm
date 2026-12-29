import { runPool } from '@/services/pdfImageSession';
import type { ResultsDefect } from '@/types';

/** Convert SVG text to a PNG base64 data URI via Canvas API */
export async function svgToBase64Png(svgText: string, width: number, height: number): Promise<string | null> {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const img = new Image();
    const svgBlob = new Blob([svgText], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(svgBlob);
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => { reject(new Error('SVG load timeout')); }, 8000);
      img.onload = () => { clearTimeout(timeout); resolve(); };
      img.onerror = () => { clearTimeout(timeout); reject(new Error('SVG load failed')); };
      img.src = url;
    });
    ctx.drawImage(img, 0, 0, width, height);
    URL.revokeObjectURL(url);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

// (Defect images now come from the real evidence in the database)

/** Fetch an image URL and convert to base64 ArrayBuffer for ExcelJS */
export async function fetchImageAsBuffer(url: string): Promise<{ buffer: ArrayBuffer; extension: 'png' | 'jpeg' } | null> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const contentType = resp.headers.get('content-type') || '';
    const buffer = await resp.arrayBuffer();

    // SVGs need to be converted to PNG via canvas
    if (contentType.includes('svg') || url.endsWith('.svg')) {
      const svgBlob = new Blob([buffer], { type: 'image/svg+xml' });
      const svgUrl = URL.createObjectURL(svgBlob);
      const canvas = document.createElement('canvas');
      canvas.width = 200;
      canvas.height = 150;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject();
        img.src = svgUrl;
      });
      ctx.drawImage(img, 0, 0, 200, 150);
      URL.revokeObjectURL(svgUrl);
      const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!pngBlob) return null;
      return { buffer: await pngBlob.arrayBuffer(), extension: 'png' };
    }

    if (contentType.includes('png')) return { buffer, extension: 'png' };
    return { buffer, extension: 'jpeg' };
  } catch {
    return null;
  }
}

/** Load the CORE Insight logo PNG for embedding in XLSX */
export async function renderLogoPng(): Promise<ArrayBuffer | null> {
  try {
    const resp = await fetch('/core-insight-logo.png');
    if (!resp.ok) return null;
    return await resp.arrayBuffer();
  } catch {
    return null;
  }
}

/** Generate XLSX with embedded images */
export async function generateXLSX(defects: ResultsDefect[], windFarmName: string, turbineName: string, includePhotos = true) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Defects');

  // Remove default grid lines
  sheet.views = [{ showGridLines: false }];

  // Merge cells for logo area so image doesn't split across column borders
  sheet.mergeCells(includePhotos ? 'A1:K2' : 'A1:J2');

  // Add logo at the top (loaded from core-insight-logo.png)
  const logoBuffer = await renderLogoPng();
  if (logoBuffer) {
    const logoId = workbook.addImage({ buffer: logoBuffer, extension: 'png' });
    sheet.addImage(logoId, {
      tl: { col: 0.2, row: 0.2 },
      ext: { width: 240, height: 80 },
    });
  }

  // Set row heights for logo area
  sheet.getRow(1).height = 45;
  sheet.getRow(2).height = 30;

  // Row 3: spacing
  sheet.addRow([]);
  sheet.addRow([]);
  sheet.addRow([]);
  sheet.getRow(3).height = 8;

  // Title row (row 4)
  const titleRow = sheet.addRow([`Defects Report - ${windFarmName} - ${turbineName}`]);
  titleRow.font = { bold: true, size: 13, color: { argb: 'FF5A8F5A' } };
  titleRow.height = 22;
  sheet.addRow([]); // row 5 spacing

  // Set column widths
  sheet.getColumn(1).width = 6;
  sheet.getColumn(2).width = 24;
  sheet.getColumn(3).width = 10;
  sheet.getColumn(4).width = 7;
  sheet.getColumn(5).width = 6;
  sheet.getColumn(6).width = 14;
  sheet.getColumn(7).width = 11;
  sheet.getColumn(8).width = 11;
  sheet.getColumn(9).width = 9;
  sheet.getColumn(10).width = 35;
  if (includePhotos) sheet.getColumn(11).width = 28;

  // Header row (row 6)
  const headers = includePhotos
    ? ['ID', 'Type', 'Category', 'Blade', 'Side', 'Distance (m)', 'Width (cm)', 'Height (cm)', 'Resolved', 'Description', 'Photo']
    : ['ID', 'Type', 'Category', 'Blade', 'Side', 'Distance (m)', 'Width (cm)', 'Height (cm)', 'Resolved', 'Description'];
  const headerRow = sheet.addRow(headers);
  headerRow.height = 20;
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF5A8F5A' } };
    cell.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {};
  });

  // Download the per-defect photos in parallel (bounded) before building rows.
  const xlsxImages = new Map<string, Awaited<ReturnType<typeof fetchImageAsBuffer>>>();
  if (includePhotos) {
    await runPool(
      [...new Set(defects.map((d) => d.images?.[0]).filter((u): u is string => !!u))],
      async (u) => {
        xlsxImages.set(u, await fetchImageAsBuffer(u));
      },
    );
  }
  // Add data rows and embed images
  const dataStartRow = sheet.rowCount + 1;
  for (let i = 0; i < defects.length; i++) {
    const d = defects[i]!;
    const rowData = [
      d.displayId,
      d.type,
      d.severity,
      d.blade,
      d.side,
      d.distanceFromRoot,
      d.widthCm ?? '',
      d.heightCm ?? '',
      d.resolved ? 'Yes' : 'No',
      d.description ?? '',
    ];
    if (includePhotos) rowData.push('');
    const row = sheet.addRow(rowData);
    row.height = includePhotos ? 75 : 22;
    row.alignment = { vertical: 'middle' };
    // No borders on cells
    row.eachCell((cell) => { cell.border = {}; });

    // Fetch and embed defect image
    if (includePhotos) {
      const imgPath = d.images?.[0] ?? null;
      const imgData = imgPath ? (xlsxImages.get(imgPath) ?? null) : null;
      if (imgData) {
        const imageId = workbook.addImage({ buffer: imgData.buffer, extension: imgData.extension });
        const rowIdx = dataStartRow + i - 1;
        sheet.addImage(imageId, {
          tl: { col: 10, row: rowIdx },
          ext: { width: 150, height: 90 },
        });
      }
    }
  }

  // Protect the header area (rows 1-7) - by default all cells are locked when sheet is protected
  // Only UNLOCK cells from row 8 onwards (data rows) so they can be edited
  for (let r = 8; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const colCount = includePhotos ? 11 : 10;
    for (let c = 1; c <= colCount; c++) {
      row.getCell(c).protection = { locked: false };
    }
  }
  // Enable sheet protection directly (no password needed)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (sheet as any).sheetProtection = { sheet: true, objects: true, scenarios: true };

  // Generate and download
  const xlsxBuffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([xlsxBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Defects_${windFarmName}_${turbineName}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
  return blob;
}

/** Image data with dimensions for proper aspect ratio rendering in PDF */
export interface ImageWithDims {
  dataUrl: string;
  width: number;
  height: number;
}

/** Try to load an image from URL as base64 data URI with its dimensions */
export async function loadImageAsBase64(url: string): Promise<ImageWithDims | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (!resp.ok) return null;
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) return null;
    const blob = await resp.blob();
    if (blob.size < 1000) return null;

    // Resize image via canvas to avoid jsPDF rendering issues with large images
    return new Promise((resolve) => {
      const timeout = setTimeout(() => resolve(null), 6000);
      const img = new Image();
      const blobUrl = URL.createObjectURL(blob);
      img.onload = () => {
        clearTimeout(timeout);
        try {
          const MAX_W = 1200;
          const MAX_H = 900;
          let w = img.naturalWidth;
          let h = img.naturalHeight;
          if (w > MAX_W) { h = Math.round(h * (MAX_W / w)); w = MAX_W; }
          if (h > MAX_H) { w = Math.round(w * (MAX_H / h)); h = MAX_H; }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) { URL.revokeObjectURL(blobUrl); resolve(null); return; }
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          URL.revokeObjectURL(blobUrl);
          resolve({ dataUrl, width: w, height: h });
        } catch {
          URL.revokeObjectURL(blobUrl);
          resolve(null);
        }
      };
      img.onerror = () => { clearTimeout(timeout); URL.revokeObjectURL(blobUrl); resolve(null); };
      img.src = blobUrl;
    });
  } catch {
    return null;
  }
}

