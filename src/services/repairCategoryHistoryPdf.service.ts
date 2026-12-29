import { jsPDF } from 'jspdf';
import autoTable, { type CellHookData } from 'jspdf-autotable';
import { supabase } from '@/lib/supabase';
import { repairService, type RepairTree } from '@/services/repair.service';
import { registerReportInBackground } from '@/services/reportRegistry.service';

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
/** Header band green, same as the repair report (#5A8F5A). */
const BAND_GREEN: RGB = [90, 143, 90];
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
  turbineId: string;
  /** Index of the date column this campaign belongs to. */
  dateIdx: number;
  tree: RepairTree;
}

interface HistoryRow {
  key: string;
  label: string;
  description: string;
  sortTurbine: string;
  sortBlade: number;
  sortNumber: string;
  /** Per date column index: [initial, final]. */
  values: Map<number, { initial: number | null; final: number | null }>;
}

/** Local calendar date (YYYY-MM-DD) of a timestamp. */
const dayKey = (iso: string): string => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/**
 * Builds and downloads the historical PDF of the category evolution of EVERY
 * defect of EVERY turbine of the wind farm across all their repair campaigns.
 * Turbines belong to the park by turbine.wind_farm_id; campaigns are taken per
 * turbine. Columns are grouped by campaign date: each date contributes an
 * initial (defect severity, as on the repair screen) and a final
 * (repair.final_category; the initial one when not repaired yet) column. The
 * "Actual" column is the latest known category. Every blade of every turbine
 * gets a row, even with no defects. Observations are left blank to fill in.
 */
export async function downloadRepairCategoryHistoryPdf(opts: {
  windFarmId: string;
  windFarmName: string | null;
  formatType: (type: string) => string;
}): Promise<void> {
  const { windFarmId, formatType } = opts;
  const windFarmName = opts.windFarmName ?? 'Parque';

  // 1. Turbines of the park, their blades and their repair campaigns.
  const { data: turbineRows, error: tErr } = await db
    .from('turbine')
    .select('id, name')
    .eq('wind_farm_id', windFarmId)
    .order('name', { ascending: true });
  if (tErr) throw new Error(tErr.message);
  const turbines = (turbineRows ?? []) as { id: string; name: string }[];
  if (turbines.length === 0) throw new Error('El parque no tiene turbinas');
  const turbineIds = turbines.map((t) => t.id);
  const turbineName = new Map(turbines.map((t) => [t.id, t.name]));

  const { data: bladeRows, error: bErr } = await db
    .from('blade')
    .select('turbine_id, position, serial_number')
    .in('turbine_id', turbineIds)
    .order('position', { ascending: true });
  if (bErr) throw new Error(bErr.message);
  const blades = (bladeRows ?? []) as {
    turbine_id: string;
    position: number;
    serial_number: string | null;
  }[];

  const { data: campRows, error } = await db
    .from('campaign')
    .select('id, name, created_at, turbine_id')
    .in('turbine_id', turbineIds)
    .eq('type', 'repair')
    .not('quote_id', 'is', null)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  const camps = (campRows ?? []) as {
    id: string;
    name: string;
    created_at: string;
    turbine_id: string;
  }[];

  // Date columns: one per distinct campaign date, oldest first.
  const dates = [...new Set(camps.map((c) => dayKey(c.created_at)))].sort();
  const trees = await Promise.all(camps.map((c) => repairService.getRepairTree(c.id)));
  const campaigns: CampaignSnapshot[] = camps.map((c, i) => ({
    id: c.id,
    name: c.name,
    createdAt: c.created_at,
    turbineId: c.turbine_id,
    dateIdx: dates.indexOf(dayKey(c.created_at)),
    tree: trees[i] ?? [],
  }));

  // 2. One row per defect. The same damage across campaigns is matched by
  //    turbine + blade + defect identifier (or type) + radius: two damages can
  //    share the identifier on the same blade and differ only by their radius.
  const rows = new Map<string, HistoryRow>();
  for (const camp of campaigns) {
    const tName = turbineName.get(camp.turbineId) ?? 'Turbina';
    for (const node of camp.tree) {
      const d = node.defect;
      const blade = d.bladeSerial || BLADE_LABELS[d.bladePosition] || String(d.bladePosition || '');
      const ident = d.defectIdentifier?.trim() || formatType(d.type);
      const key = `${camp.turbineId}|${norm(blade)}|${norm(ident)}|${d.distanceFromRoot || ''}`;
      let row = rows.get(key);
      if (!row) {
        const code = d.defectNumber ?? BLADE_LABELS[d.bladePosition] ?? '';
        row = {
          key,
          label: `${tName}-${code}`,
          description:
            (d.defectIdentifier?.trim()
              ? `${formatType(d.type)} - ${d.defectIdentifier.trim()}`
              : formatType(d.type)) +
            (d.distanceFromRoot
              ? ` · Radio ${Math.round(d.distanceFromRoot * 1000).toLocaleString('es-CL')} mm`
              : ''),
          sortTurbine: tName,
          sortBlade: d.bladePosition || 99,
          sortNumber: code,
          values: new Map(),
        };
        rows.set(key, row);
      }
      const initial = d.severity || node.startCategory || null;
      row.values.set(camp.dateIdx, {
        initial,
        // Not repaired (no final category yet) → keep the last registered
        // category, i.e. the initial one of this campaign.
        final: node.finalCategory ?? initial,
      });
    }
  }

  // 2b. Every blade of every turbine is listed: a blade with no defect in any
  //     campaign still gets its own row (e.g. "WTG06-B · Sin daños registrados").
  for (const b of blades) {
    const tName = turbineName.get(b.turbine_id) ?? 'Turbina';
    const hasDefects = [...rows.values()].some(
      (r) => r.sortTurbine === tName && r.sortBlade === b.position,
    );
    if (hasDefects) continue;
    const letter = BLADE_LABELS[b.position] ?? String(b.position);
    rows.set(`blade|${b.turbine_id}|${b.position}`, {
      key: `blade|${b.turbine_id}|${b.position}`,
      label: `${tName}-${letter}`,
      description: `${b.serial_number ? `Pala Nº ${b.serial_number} · ` : ''}Sin daños registrados`,
      sortTurbine: tName,
      sortBlade: b.position,
      sortNumber: letter,
      values: new Map(),
    });
  }
  const sorted = [...rows.values()].sort(
    (a, b) =>
      a.sortTurbine.localeCompare(b.sortTurbine, undefined, { numeric: true }) ||
      a.sortBlade - b.sortBlade ||
      a.sortNumber.localeCompare(b.sortNumber, undefined, { numeric: true }),
  );

  // 3. Table body: [Daño, Descripción, (Inicial, Final) × dates, Actual, Observaciones]
  const catCols: number[] = []; // column indexes holding categories
  const head: string[] = ['Daño', 'Descripción'];
  dates.forEach((d) => {
    catCols.push(head.length);
    head.push(`${fmtDate(d)}\nInicial`);
    catCols.push(head.length);
    head.push(`${fmtDate(d)}\nFinal`);
  });
  const actualCol = head.length;
  catCols.push(actualCol);
  head.push(`${fmtDate(new Date().toISOString())}\nActual`);
  const obsCol = head.length;
  head.push('Observaciones');

  const body = sorted.map((r) => {
    const cells: string[] = [r.label, r.description];
    let actual: number | null = null;
    dates.forEach((_, di) => {
      const v = r.values.get(di);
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
  // Header band + CORE Insight logo (core-insight-logo.png), loaded and drawn
  // exactly like the repair report cover (60×20 mm). The logo is white/gray,
  // so it sits on the same green (#5A8F5A) the repair report uses behind it.
  doc.setFillColor(...BAND_GREEN);
  doc.rect(0, 0, pageW, 30, 'F');
  try {
    const resp = await fetch('/core-insight-logo.png');
    if (resp.ok) {
      const bytes = new Uint8Array(await resp.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
      doc.addImage('data:image/png;base64,' + btoa(binary), 'PNG', margin, 5, 60, 20);
    }
  } catch (e) {
    console.warn('[repairCategoryHistoryPdf] Could not load core-insight-logo.png:', e);
  }
  doc.setTextColor(...HEADER_BLUE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  const title = `${windFarmName} — Reporte histórico de palas`;
  doc.text(title, margin, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text(
    `Turbinas: ${turbines.length} · Campañas de reparación: ${campaigns.length}`,
    margin,
    48,
    { maxWidth: pageW - margin * 2 },
  );

  // Column widths fitted to the page: category columns are fixed, the
  // description takes ~60% of what is left and observations the rest.
  const catW = 16;
  const usable = pageW - margin * 2;
  const free = Math.max(60, usable - 22 - catCols.length * catW);
  const descW = Math.min(60, Math.round(free * 0.6));
  const obsW = Math.max(20, free - descW);
  const allCats = new Set<number>();
  autoTable(doc, {
    startY: 54,
    margin: { left: margin, right: margin },
    head: [head],
    body,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 1.8, lineColor: [191, 191, 191], lineWidth: 0.2, valign: 'middle' },
    headStyles: { fillColor: HEADER_BG, textColor: HEADER_BLUE, fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { fontStyle: 'bold', textColor: HEADER_BLUE, cellWidth: 22 },
      1: { cellWidth: descW },
      [obsCol]: { cellWidth: obsW },
    },
    didParseCell: (data: CellHookData) => {
      const col = data.column.index;
      if (data.section === 'head') {
        if (catCols.includes(col)) {
          data.cell.styles.cellWidth = catW;
          data.cell.styles.fontSize = 7.5;
        }
        if (col === actualCol) data.cell.styles.fillColor = ACTUAL_BG;
        return;
      }
      if (data.row.index % 2 === 0 && !catCols.includes(col)) data.cell.styles.fillColor = ROW_ALT;
      if (catCols.includes(col)) {
        data.cell.styles.halign = 'center';
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.cellWidth = catW;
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

  const filename = `reporte-historico-palas_${safe(windFarmName)}_${new Date().toISOString().slice(0, 10)}.pdf`;
  // Capture the blob before saving so the same file goes to the registry.
  const blob = doc.output('blob') as Blob;
  doc.save(filename);
  // Keep a copy in the report registry (/inspections/reports). Best-effort.
  registerReportInBackground({ type: 'repair_history', referenceId: windFarmId, blob, filename });
}
