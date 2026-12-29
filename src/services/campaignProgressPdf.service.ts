import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { supabase } from '@/lib/supabase';
import {
  dayKey,
  itemsOn,
  progressAt,
  progressDays,
  unitsCompletedBy,
  type ProgressCampaign,
  type ProgressKind,
  type ProgressRange,
} from '@/services/campaignProgress.service';
import { registerReportInBackground } from '@/services/reportRegistry.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

/**
 * "Informe de Avance" PDF of the campaign-progress dashboard. One section per
 * campaign type, each opened with THAT type's report cover:
 *   - Reparaciones / Limpieza → /repairs.png cover (same as repair & cleaning reports)
 *   - Polipastos              → /Portada_polipasto.png cover (same as the hoist report)
 * Then KPIs, the cumulative-progress-per-day chart, the work-per-day chart, the
 * campaign table and the detail of every turbine / repair. Same numbers as the
 * dashboard (campaignProgress.service).
 */

type RGB = [number, number, number];

const PAGE_W = 210;
const PAGE_H = 297;
const M = 14;
const GREEN: RGB = [90, 143, 90];
const PALETTE: RGB[] = [
  [44, 62, 107],
  [90, 158, 90],
  [208, 138, 60],
  [107, 143, 181],
  [164, 90, 82],
  [138, 138, 138],
  [75, 111, 68],
  [122, 92, 153],
];

const KIND_INFO: Record<ProgressKind, { title: string; unit: string; items: string; cover: 'repair' | 'hoist'; coverLine: string }> = {
  repair: { title: 'Reparaciones', unit: 'Reparaciones', items: 'etapas', cover: 'repair', coverLine: 'Palas de turbina eólica' },
  cleaning: { title: 'Limpieza', unit: 'Turbinas', items: 'zonas', cover: 'repair', coverLine: 'Palas de turbina eólica' },
  hoist: { title: 'Certificación de polipastos', unit: 'Turbinas', items: 'ítems', cover: 'hoist', coverLine: 'Polipastos de turbina eólica' },
};

const RANGE_LABEL: Record<ProgressRange, string> = {
  all: 'Desde el inicio',
  '30': 'Últimos 30 días',
  '7': 'Últimos 7 días',
};

const fmtDay = (k: string) => {
  const [y, m, d] = k.split('-');
  return `${d}-${m}-${y}`;
};
const shortDay = (k: string) => {
  const [, m, d] = k.split('-');
  return `${d}/${m}`;
};

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  const ok = await new Promise<boolean>((resolve) => {
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = src;
  });
  return ok && img.naturalWidth > 0 ? img : null;
}

async function loadLogo(): Promise<string | null> {
  try {
    const resp = await fetch('/core-insight-logo.png');
    if (!resp.ok) return null;
    const bytes = new Uint8Array(await resp.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
    return 'data:image/png;base64,' + btoa(binary);
  } catch {
    return null;
  }
}

async function reportedByName(): Promise<string> {
  try {
    const { data: authData } = await supabase.auth.getUser();
    const uid = authData?.user?.id;
    if (!uid) return 'N/A';
    const { data: prof } = await db.from('profiles').select('name, last_name').eq('id', uid).single();
    const name = [prof?.name, prof?.last_name].filter(Boolean).join(' ').trim();
    return name || 'N/A';
  } catch {
    return 'N/A';
  }
}

/**
 * Cover page. 'repair' layout = repair & cleaning reports (full image, logo
 * top-left, title low on the page); 'hoist' layout = hoist report (image cropped
 * to A4, logo top-right, title around the middle). Green overlay baked in.
 */
async function renderCover(
  doc: jsPDF,
  layout: 'repair' | 'hoist',
  titleLines: string[],
  subtitles: string[],
  reportedBy: string,
  logo: string | null,
) {
  const margin = 20;
  const img = await loadImage(layout === 'hoist' ? '/Portada_polipasto.png' : '/repairs.png');
  if (img) {
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;
    if (layout === 'hoist') {
      const ratio = PAGE_W / PAGE_H;
      if (sw / sh > ratio) sw = Math.round(sh * ratio);
      else sh = Math.round(sw / ratio);
      sx = Math.round((img.naturalWidth - sw) / 2);
      sy = Math.round((img.naturalHeight - sh) / 2);
    }
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const c = canvas.getContext('2d')!;
    c.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    c.fillStyle = 'rgba(90, 143, 90, 0.55)';
    c.fillRect(0, 0, sw, sh);
    doc.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, PAGE_W, PAGE_H);
  } else {
    doc.setFillColor(...GREEN);
    doc.rect(0, 0, PAGE_W, PAGE_H * 0.7, 'F');
  }
  if (logo) {
    const x = layout === 'hoist' ? PAGE_W - margin - 60 : margin;
    doc.addImage(logo, 'PNG', x, 15, 60, 20);
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(30);
  let y = layout === 'hoist' ? PAGE_H * 0.42 : PAGE_H * 0.73;
  for (const line of titleLines) {
    doc.text(line, PAGE_W - margin, y, { align: 'right' });
    y += 11;
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(14);
  subtitles.forEach((s, i) => doc.text(s, PAGE_W - margin, y + 6 + i * 8, { align: 'right' }));
  doc.setFontSize(11);
  const fy = PAGE_H - 15;
  doc.text('Generado por', margin + 10, fy);
  doc.text(reportedBy, margin + 10, fy + 5);
  doc.text('Con tecnología', PAGE_W - margin - 10, fy, { align: 'right' });
  doc.text('CORE Insight', PAGE_W - margin - 10, fy + 5, { align: 'right' });
  doc.setTextColor(0, 0, 0);
}

/** Green band header of a content page. */
function bandHeader(doc: jsPDF, title: string, sub: string) {
  doc.setFillColor(...GREEN);
  doc.rect(0, 0, PAGE_W, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(title, PAGE_W / 2, 12, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(sub, PAGE_W / 2, 20, { align: 'center' });
  doc.setTextColor(0, 0, 0);
}

function kpis(doc: jsPDF, y: number, items: { label: string; value: string; sub?: string }[]): number {
  const gap = 3;
  const w = (PAGE_W - 2 * M - gap * (items.length - 1)) / items.length;
  const h = 20;
  items.forEach((k, i) => {
    const x = M + i * (w + gap);
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, w, h, 2, 2, 'FD');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, x + 3, y + 5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(26, 26, 26);
    doc.text(k.value, x + 3, y + 12.5);
    doc.setFont('helvetica', 'normal');
    if (k.sub) {
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      doc.text(k.sub, x + 3, y + 17);
    }
  });
  doc.setTextColor(0, 0, 0);
  return y + h;
}

/** Axis frame + horizontal grid. Returns the plot box. */
function frame(doc: jsPDF, title: string, x: number, y: number, w: number, h: number, yMax: number, yUnit: string) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(title, x, y);
  const px = x + 12;
  const py = y + 5;
  const pw = w - 14;
  const ph = h - 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  for (let i = 0; i <= 4; i++) {
    const v = (yMax * i) / 4;
    const gy = py + ph - (ph * i) / 4;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(px, gy, px + pw, gy);
    doc.text(`${Math.round(v)}${yUnit}`, px - 1.5, gy + 1, { align: 'right' });
  }
  doc.setTextColor(0, 0, 0);
  return { px, py, pw, ph };
}

function xLabels(doc: jsPDF, days: string[], px: number, pw: number, baseY: number, slot: (i: number) => number) {
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  const step = Math.max(1, Math.ceil(days.length / 12));
  days.forEach((d, i) => {
    const last = days.length - 1;
    // Every `step` days + the last day; skip a step label too close to the last.
    if (i !== last && (i % step !== 0 || last - i < step / 2)) return;
    doc.text(shortDay(d), slot(i), baseY + 4, { align: 'center' });
  });
  doc.setTextColor(0, 0, 0);
  void px;
  void pw;
}

function legend(doc: jsPDF, names: { name: string; color: RGB; dashed?: boolean }[], y: number): number {
  doc.setFontSize(7);
  let x = M;
  let row = y;
  for (const n of names) {
    const w = doc.getTextWidth(n.name) + 9;
    if (x + w > PAGE_W - M) {
      x = M;
      row += 4.5;
    }
    doc.setFillColor(...n.color);
    doc.circle(x + 1.3, row - 1, 1.2, 'F');
    doc.setTextColor(55, 65, 81);
    doc.text(n.name, x + 4, row);
    x += w;
  }
  doc.setTextColor(0, 0, 0);
  return row + 3;
}

function cumulativeChart(doc: jsPDF, campaigns: ProgressCampaign[], days: string[], y: number): number {
  const h = 78;
  const { px, py, pw, ph } = frame(doc, 'Avance acumulado por día', M, y, PAGE_W - 2 * M, h, 100, '%');
  const n = days.length;
  const xAt = (i: number) => (n <= 1 ? px + pw / 2 : px + (pw * i) / (n - 1));
  const yAt = (v: number) => py + ph - (ph * v) / 100;
  const drawStep = (values: number[], color: RGB, dashed: boolean) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(0.6);
    if (dashed) doc.setLineDashPattern([1.5, 1.2], 0);
    for (let i = 0; i < values.length; i++) {
      const x0 = xAt(i);
      const y0 = yAt(values[i]!);
      if (i < values.length - 1) {
        const x1 = xAt(i + 1);
        doc.line(x0, y0, x1, y0);
        doc.line(x1, y0, x1, yAt(values[i + 1]!));
      } else if (n === 1) {
        doc.line(x0 - 2, y0, x0 + 2, y0);
      }
    }
    doc.setLineDashPattern([], 0);
  };
  campaigns.forEach((c, i) => drawStep(days.map((d) => progressAt(c.units, d)), PALETTE[i % PALETTE.length]!, false));
  const multi = campaigns.length > 1;
  if (multi) drawStep(days.map((d) => progressAt(campaigns.flatMap((c) => c.units), d)), [26, 26, 26], true);
  xLabels(doc, days, px, pw, py + ph, xAt);
  const names = campaigns.map((c, i) => ({ name: c.name, color: PALETTE[i % PALETTE.length]! }));
  if (multi) names.push({ name: 'Total', color: [26, 26, 26] });
  return legend(doc, names, py + ph + 9);
}

function dailyChart(doc: jsPDF, campaigns: ProgressCampaign[], days: string[], items: string, y: number): number {
  const h = 62;
  const per = days.map((d) => campaigns.map((c) => itemsOn(c.units, d)));
  const max = Math.max(1, ...per.map((r) => r.reduce((a, b) => a + b, 0)));
  const yMax = Math.ceil(max / 4) * 4;
  const { px, py, pw, ph } = frame(doc, `Trabajo realizado por día (${items})`, M, y, PAGE_W - 2 * M, h, yMax, '');
  const n = days.length;
  const slotW = pw / Math.max(1, n);
  const barW = Math.max(0.4, Math.min(6, slotW * 0.7));
  const xAt = (i: number) => px + slotW * i + slotW / 2;
  per.forEach((row, i) => {
    let acc = 0;
    row.forEach((v, ci) => {
      if (!v) return;
      const hh = (ph * v) / yMax;
      doc.setFillColor(...PALETTE[ci % PALETTE.length]!);
      doc.rect(xAt(i) - barW / 2, py + ph - ((ph * acc) / yMax) - hh, barW, hh, 'F');
      acc += v;
    });
  });
  xLabels(doc, days, px, pw, py + ph, xAt);
  return py + ph + 8;
}

async function renderSection(
  doc: jsPDF,
  kind: ProgressKind,
  campaigns: ProgressCampaign[],
  farmName: string,
  range: ProgressRange,
  reportedBy: string,
  logo: string | null,
  coverPages: number[],
) {
  const info = KIND_INFO[kind];
  const today = dayKey(new Date());
  const generated = new Date().toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' });

  if (doc.getNumberOfPages() > 1 || coverPages.length > 0) doc.addPage();
  coverPages.push(doc.getNumberOfPages());
  await renderCover(
    doc,
    info.cover,
    [info.coverLine, 'Informe de Avance'],
    [farmName, `${info.title} · ${campaigns.length} ${campaigns.length === 1 ? 'campaña' : 'campañas'}`, fmtDay(today)],
    reportedBy,
    logo,
  );

  const all = campaigns.flatMap((c) => c.units);
  const days = progressDays(campaigns, range);
  const current = progressAt(all, today);
  const d7 = new Date();
  d7.setDate(d7.getDate() - 7);
  const delta = Math.round((current - progressAt(all, dayKey(d7))) * 10) / 10;
  const pp = (v: number) => `${v >= 0 ? '+' : ''}${v} pp`;

  doc.addPage();
  bandHeader(doc, `AVANCE DE CAMPAÑAS — ${info.title.toUpperCase()}`, `${farmName} · ${RANGE_LABEL[range]} · Generado ${generated}`);
  let y = kpis(doc, 32, [
    { label: 'Campañas', value: String(campaigns.length) },
    { label: info.unit, value: `${unitsCompletedBy(all, today)}/${all.length}`, sub: 'completadas' },
    { label: 'Avance actual', value: `${current}%` },
    { label: 'Últimos 7 días', value: pp(delta) },
    { label: 'Hoy', value: String(itemsOn(all, today)), sub: info.items },
  ]);
  y = cumulativeChart(doc, campaigns, days, y + 10);
  y = dailyChart(doc, campaigns, days, info.items, y + 8);

  // Campaign table.
  autoTable(doc, {
    startY: y + 4,
    head: [['Campaña', info.unit, 'Avance', 'Últimos 7 días', 'Última actividad']],
    body: campaigns.map((c) => {
      const p = progressAt(c.units, today);
      const dlt = Math.round((p - progressAt(c.units, dayKey(d7))) * 10) / 10;
      const last = c.units.flatMap((u) => u.doneAt).sort().pop();
      return [c.name, `${unitsCompletedBy(c.units, today)}/${c.units.length}`, `${p}%`, pp(dlt), last ? fmtDay(dayKey(last)) : '—'];
    }),
    styles: { fontSize: 8, cellPadding: 1.6 },
    headStyles: { fillColor: GREEN, textColor: [255, 255, 255], fontStyle: 'bold' },
    margin: { left: M, right: M, top: 14, bottom: 20 },
    didParseCell: (hook) => {
      if (hook.section === 'body' && hook.column.index === 0) {
        hook.cell.styles.textColor = PALETTE[hook.row.index % PALETTE.length]!;
        hook.cell.styles.fontStyle = 'bold';
      }
    },
  });

  // Detail per campaign: every turbine / repair.
  for (const c of campaigns) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const lastY = ((doc as any).lastAutoTable?.finalY as number) ?? y;
    autoTable(doc, {
      startY: lastY + 8,
      head: [[{ content: c.name, colSpan: 4, styles: { halign: 'left', fillColor: [239, 245, 239], textColor: [26, 26, 26] } }], ['Unidad', `Avance (${info.items})`, '%', 'Última actividad']],
      body: c.units.map((u) => {
        const done = Math.min(u.doneAt.length, u.total);
        const pct = u.total ? Math.round((done / u.total) * 1000) / 10 : 0;
        const last = [...u.doneAt].sort().pop();
        return [u.label, `${done}/${u.total}`, `${pct}%${u.completed ? ' · completa' : ''}`, last ? fmtDay(dayKey(last)) : '—'];
      }),
      styles: { fontSize: 7.5, cellPadding: 1.3 },
      headStyles: { fillColor: [241, 245, 249], textColor: [55, 65, 81], fontStyle: 'bold' },
      margin: { left: M, right: M, top: 14, bottom: 20 },
    });
  }
}

function addFooters(doc: jsPDF, farmName: string, coverPages: number[]) {
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    if (coverPages.includes(i)) continue;
    doc.setPage(i);
    doc.setDrawColor(200, 200, 200);
    doc.line(20, PAGE_H - 16, PAGE_W - 20, PAGE_H - 16);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120, 120, 120);
    doc.text(farmName, 20, PAGE_H - 10);
    doc.text(`${i}`, PAGE_W / 2, PAGE_H - 10, { align: 'center' });
    doc.text('CORE Insight', PAGE_W - 20, PAGE_H - 10, { align: 'right' });
    doc.setTextColor(0, 0, 0);
  }
}

/**
 * Build and download the progress PDF of a wind farm. `kinds` = the sections to
 * include (one type, or all the types the farm has), each with its own cover.
 */
export async function exportCampaignProgressPdf(params: {
  farmName: string;
  /** Wind farm id → reference_id in the report registry (skipped when absent). */
  windFarmId?: string;
  data: Record<ProgressKind, ProgressCampaign[]>;
  kinds: ProgressKind[];
  range: ProgressRange;
}): Promise<void> {
  const kinds = params.kinds.filter((k) => params.data[k].length > 0);
  if (kinds.length === 0) throw new Error('No hay campañas para exportar.');
  const doc = new jsPDF('p', 'mm', 'a4');
  const [reportedBy, logo] = await Promise.all([reportedByName(), loadLogo()]);
  const coverPages: number[] = [];
  for (const k of kinds) {
    await renderSection(doc, k, params.data[k], params.farmName, params.range, reportedBy, logo, coverPages);
  }
  addFooters(doc, params.farmName, coverPages);
  const kindName = kinds.length === 1 ? KIND_INFO[kinds[0]!].title : 'Campañas';
  const filename = `Avance_${kindName}_${params.farmName}_${fmtDay(dayKey(new Date()))}.pdf`.replace(/[\s/\\]+/g, '_');
  const blob = doc.output('blob') as Blob;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  // Keep a copy in the report registry (/inspections/reports). Best-effort.
  // Dated snapshots: only the same file (same day + same types) is replaced.
  if (params.windFarmId) {
    registerReportInBackground({
      type: 'campaign_progress',
      referenceId: params.windFarmId,
      blob,
      filename,
      replace: 'filename',
    });
  }
}
