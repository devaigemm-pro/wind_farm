import { jsPDF } from 'jspdf';
import autoTable, { type CellHookData } from 'jspdf-autotable';
import { supabase } from '@/lib/supabase';
import { repairService, type RepairTree } from '@/services/repair.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

type RGB = [number, number, number];

/** Category cell colors (fill, text). Mirrors the reference sheet:
 *  Cat 2 green (low), Cat 3 yellow (medium), Cat 4 orange (critical). */
const CAT_STYLE: Record<number, { fill: RGB; text: RGB }> = {
  1: { fill: [169, 208, 142], text: [255, 255, 255] },
  2: { fill: [112, 173, 71], text: [255, 255, 255] },
  3: { fill: [255, 230, 153], text: [156, 101, 0] },
  4: { fill: [237, 125, 49], text: [255, 255, 255] },
  5: { fill: [192, 0, 0], text: [255, 255, 255] },
};
const CAT_LEGEND: Record<number, string> = {
  1: 'Cat 1 (Muy baja)',
  2: 'Cat 2 (Baja)',
  3: 'Cat 3 (Media)',
  4: 'Cat 4 (Crítica)',
  5: 'Cat 5 (Muy crítica)',
};
const HEADER_BLUE: RGB = [31, 78, 121];
const HEADER_BG: RGB = [221, 235, 247];
const ROW_ALT: RGB = [217, 225, 242];
const ACTUAL_BG: RGB = [242, 220, 219];
/** Light green page background. */
const PAGE_BG: RGB = [232, 245, 233];
const BLADE_LABELS: Record<number, string> = { 1: 'A', 2: 'B', 3: 'C' };

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
// Format the calendar date of a timestamp in local time. A bare "YYYY-MM-DD"
// is read as a local date (new Date() would treat it as UTC and shift a day).
const fmtDate = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(iso);
  if (isNaN(d.getTime())) return '-';
  return `${d.getDate()}-${MONTHS[d.getMonth()]}-${String(d.getFullYear()).slice(2)}`;
};
const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const safe = (s: string) => s.replace(/[^\w.-]+/g, '_');

interface CampaignSnapshot {
  id: string;
  name: string;
  createdAt: string;
  tree: RepairTree;
}

interface HistoryRow {
  key: string;
  label: string;
  description: string;
  sortBlade: number;
  sortNumber: string;
  /** Per campaign index: [initial, final]. */
  values: Map<number, { initial: number | null; final: number | null }>;
}

/**
 * Builds and downloads the historical PDF of the category evolution of EVERY
 * defect of a turbine across all its repair campaigns. Each repair campaign
 * contributes two columns: initial category (defect severity, as shown on the
 * repair screen) and final category (repair.final_category). The "Actual"
 * column is the latest known category. Observations are left blank to fill in.
 */
/** Brand green used to highlight the word "Insight" of the logo. */
const INSIGHT_GREEN: RGB = [76, 175, 80];

/**
 * Loads /core-insight-logo.png and recolors the word "Insight" (right ~34% of
 * the image, gray/white pixels only; the green separator bar is untouched) to
 * brand green, keeping its shading. Returns a PNG data URL, or null if the
 * logo can't be loaded.
 */
async function loadLogoWithGreenInsight(): Promise<string | null> {
  const img = new Image();
  img.src = '/core-insight-logo.png';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('logo'));
  });
  // Downscale (source is 2172px wide) to keep the PDF light.
  const w = Math.min(img.naturalWidth, 900);
  const h = Math.round((img.naturalHeight * w) / img.naturalWidth);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  const image = ctx.getImageData(0, 0, w, h);
  const px = image.data;
  const x0 = Math.floor(w * 0.66);
  for (let y = 0; y < h; y++) {
    for (let x = x0; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = px[i] ?? 0;
      const g = px[i + 1] ?? 0;
      const b = px[i + 2] ?? 0;
      if ((px[i + 3] ?? 0) === 0) continue;
      if (Math.abs(r - g) >= 25 || Math.abs(g - b) >= 25) continue; // not gray
      const f = 0.55 + 0.45 * ((r + g + b) / 3 / 255);
      px[i] = Math.round(INSIGHT_GREEN[0] * f);
      px[i + 1] = Math.round(INSIGHT_GREEN[1] * f);
      px[i + 2] = Math.round(INSIGHT_GREEN[2] * f);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

export async function downloadRepairCategoryHistoryPdf(opts: {
  turbineId: string;
  turbineName: string | null;
  windFarmName: string | null;
  formatType: (type: string) => string;
}): Promise<void> {
  const { turbineId, formatType } = opts;
  const turbineName = opts.turbineName ?? 'Turbina';

  // 1. All repair campaigns of the turbine, oldest first.
  const { data: campRows, error } = await db
    .from('campaign')
    .select('id, name, created_at')
    .eq('turbine_id', turbineId)
    .eq('type', 'repair')
    .not('quote_id', 'is', null)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  const campaigns: CampaignSnapshot[] = [];
  for (const c of (campRows ?? []) as { id: string; name: string; created_at: string }[]) {
    const tree = await repairService.getRepairTree(c.id);
    campaigns.push({ id: c.id, name: c.name, createdAt: c.created_at, tree });
  }
  if (campaigns.length === 0) throw new Error('La turbina no tiene campañas de reparación');

  // 2. One row per defect. The same damage across campaigns is matched by
  //    blade + defect identifier (or type) + radius: two damages can share the
  //    identifier on the same blade and differ only by their radius.
  const rows = new Map<string, HistoryRow>();
  campaigns.forEach((camp, ci) => {
    for (const node of camp.tree) {
      const d = node.defect;
      const blade = d.bladeSerial || BLADE_LABELS[d.bladePosition] || String(d.bladePosition || '');
      const ident = d.defectIdentifier?.trim() || formatType(d.type);
      const key = `${norm(blade)}|${norm(ident)}|${d.distanceFromRoot || ''}`;
      let row = rows.get(key);
      if (!row) {
        const code = d.defectNumber ?? BLADE_LABELS[d.bladePosition] ?? '';
        row = {
          key,
          label: `${turbineName}-${code}`,
          description:
            (d.defectIdentifier?.trim()
              ? `${formatType(d.type)} - ${d.defectIdentifier.trim()}`
              : formatType(d.type)) +
            (d.distanceFromRoot
              ? ` · Radio ${Math.round(d.distanceFromRoot * 1000).toLocaleString('es-CL')} mm`
              : ''),
          sortBlade: d.bladePosition || 99,
          sortNumber: code,
          values: new Map(),
        };
        rows.set(key, row);
      }
      row.values.set(ci, {
        initial: d.severity || node.startCategory || null,
        final: node.finalCategory,
      });
    }
  });
  const sorted = [...rows.values()].sort(
    (a, b) =>
      a.sortBlade - b.sortBlade ||
      a.sortNumber.localeCompare(b.sortNumber, undefined, { numeric: true }),
  );

  // 3. Table body: [Daño, Descripción, (Inicial, Final) × campaigns, Actual, Observaciones]
  const catCols: number[] = []; // column indexes holding categories
  const head: string[] = ['Daño', 'Descripción'];
  campaigns.forEach((c) => {
    catCols.push(head.length);
    head.push(`${fmtDate(c.createdAt)}\nInicial`);
    catCols.push(head.length);
    head.push(`${fmtDate(c.createdAt)}\nFinal`);
  });
  const actualCol = head.length;
  catCols.push(actualCol);
  head.push(`${fmtDate(new Date().toISOString())}\nActual`);
  const obsCol = head.length;
  head.push('Observaciones');

  const body = sorted.map((r) => {
    const cells: string[] = [r.label, r.description];
    let actual: number | null = null;
    campaigns.forEach((_, ci) => {
      const v = r.values.get(ci);
      cells.push(v?.initial != null ? String(v.initial) : '');
      cells.push(v?.final != null ? String(v.final) : '');
      if (v?.initial != null) actual = v.initial;
      if (v?.final != null) actual = v.final;
    });
    cells.push(actual != null ? String(actual) : '');
    cells.push('');
    return cells;
  });

  // 4. Render.
  const landscape = head.length > 9;
  const doc = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 12;
  const paintBackground = () => {
    doc.setFillColor(...PAGE_BG);
    doc.rect(0, 0, pageW, doc.internal.pageSize.getHeight(), 'F');
  };
  paintBackground();

  try {
    const logo = await loadLogoWithGreenInsight();
    if (logo) doc.addImage(logo, 'PNG', margin, 10, 42, 14);
  } catch {
    /* logo is optional */
  }

  doc.setTextColor(...HEADER_BLUE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  const title = `${opts.windFarmName ? `${opts.windFarmName} — ` : ''}${turbineName} — Reporte histórico de palas`;
  doc.text(title, margin, 33);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text(
    `Campañas: ${campaigns.map((c) => c.name).join(' · ')}`,
    margin,
    39,
    { maxWidth: pageW - margin * 2 },
  );

  const allCats = new Set<number>();
  autoTable(doc, {
    startY: 45,
    margin: { left: margin, right: margin },
    head: [head],
    body,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 1.8, lineColor: [191, 191, 191], lineWidth: 0.2, valign: 'middle' },
    headStyles: { fillColor: HEADER_BG, textColor: HEADER_BLUE, fontStyle: 'bold', halign: 'center' },
    // Pages added by the table get the same background before anything is drawn.
    willDrawPage: (data) => {
      if (data.pageNumber > 1) paintBackground();
    },
    columnStyles: {
      0: { fontStyle: 'bold', textColor: HEADER_BLUE, cellWidth: 24 },
      1: { cellWidth: landscape ? 60 : 48 },
      [obsCol]: { cellWidth: landscape ? 55 : 'auto' },
    },
    didParseCell: (data: CellHookData) => {
      const col = data.column.index;
      if (data.section === 'head') {
        if (catCols.includes(col)) {
          data.cell.styles.cellWidth = 18;
          data.cell.styles.fontSize = 7.5;
        }
        if (col === actualCol) data.cell.styles.fillColor = ACTUAL_BG;
        return;
      }
      if (data.row.index % 2 === 0 && !catCols.includes(col)) data.cell.styles.fillColor = ROW_ALT;
      if (catCols.includes(col)) {
        data.cell.styles.halign = 'center';
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.cellWidth = 18;
        const n = Number(data.cell.raw);
        const st = CAT_STYLE[n];
        if (st) {
          allCats.add(n);
          data.cell.styles.fillColor = st.fill;
          data.cell.styles.textColor = st.text;
        } else if (data.row.index % 2 === 0) {
          data.cell.styles.fillColor = ROW_ALT;
        }
        if (col === actualCol) data.cell.styles.fontSize = 10;
      }
    },
    didDrawCell: (data: CellHookData) => {
      // Thick frame around the "Actual" column, like the reference sheet.
      if (data.column.index !== actualCol) return;
      doc.setDrawColor(64, 64, 64);
      doc.setLineWidth(0.6);
      const { x, y, width, height } = data.cell;
      doc.line(x, y, x, y + height);
      doc.line(x + width, y, x + width, y + height);
      if (data.section === 'head' && data.row.index === 0) doc.line(x, y, x + width, y);
      if (data.section === 'body' && data.row.index === body.length - 1) doc.line(x, y + height, x + width, y + height);
    },
  });

  // 5. Legend.
  const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 60;
  let y = finalY + 8;
  if (y > doc.internal.pageSize.getHeight() - 15) {
    doc.addPage();
    paintBackground();
    y = 20;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...HEADER_BLUE);
  doc.text('Leyenda Categoría:', margin, y + 4.5);
  const legendCats = [...(allCats.size ? allCats : new Set([2, 3, 4]))].sort();
  let x = margin + 34;
  const w = 32;
  for (const n of legendCats) {
    const st = CAT_STYLE[n];
    if (!st) continue;
    doc.setFillColor(...st.fill);
    doc.rect(x, y, w, 7, 'F');
    doc.setTextColor(...st.text);
    doc.text(CAT_LEGEND[n] ?? `Cat ${n}`, x + w / 2, y + 4.7, { align: 'center' });
    x += w;
  }

  doc.save(`reporte-historico-palas_${safe(turbineName)}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
