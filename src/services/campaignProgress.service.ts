import { supabase } from '@/lib/supabase';
import { chunkArray } from '@/utils/chunk';
import { CLEANING_ZONE_CATALOG } from '@/constants/cleaning-zones';
import { HOIST_CERT_CATALOG } from '@/constants/hoist-certification-steps';
import { REPAIR_STAGE_CATALOG, SAN_PEDRO_V2_BY_CODE, isSanPedroV2 } from '@/constants/repair-stages';
import { HOIST_BRAKE_ALTERNATIVES } from '@/services/hoistCertification.service';
import type { Database } from '@/types/supabase';
type TableName = keyof Database['public']['Tables'];

const db = supabase;

/**
 * Daily progress of the repair, cleaning and hoist-certification campaigns of a
 * wind farm. Progress uses the SAME rules as each workflow page:
 *   - Limpieza: a leaf zone is done when it has ≥1 photo (10 zones per turbine).
 *   - Polipastos: an item is done when it has its data (check cumple/no cumple,
 *     measurement value, photo ≥1); the two brake clearances count as one.
 *   - Reparaciones: a stage is done when it has ≥1 photo; only the stages the
 *     web shows count (mandatory + optional groups unlocked in the app). A
 *     completed repair counts 100% from its completed_at.
 * Each done item carries the DATE it was done (first photo captured_at, or the
 * row's created_at), so the dashboard can rebuild the real progress per day.
 */

export type ProgressKind = 'repair' | 'cleaning' | 'hoist';

/** One unit of work (a repair of one defect, a turbine to clean / certify). */
export interface ProgressUnit {
  id: string;
  label: string;
  total: number;
  /** One timestamp (ISO) per done item. */
  doneAt: string[];
  /** Unit finished (repair completed / every item done). */
  completed: boolean;
}

export interface ProgressCampaign {
  id: string;
  kind: ProgressKind;
  name: string;
  /** Route of the campaign page. */
  path: string;
  createdAt: string;
  units: ProgressUnit[];
}

export interface WindFarmOption {
  id: string;
  name: string;
}

type Row = Record<string, unknown>;

/** Max requests in flight per readIn call. */
const READ_CONCURRENCY = 6;

/**
 * Paged `in` read (PostgREST returns at most 1000 rows per request).
 * Id chunks are fetched in PARALLEL (bounded), not one after another: the
 * dashboard used to chain dozens of sequential round trips.
 */
async function readIn(table: string, cols: string, column: string, ids: string[]): Promise<Row[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  const chunks = chunkArray(unique, 100);
  const results: Row[][] = new Array(chunks.length);
  let next = 0;
  const worker = async () => {
    while (next < chunks.length) {
      const i = next++;
      results[i] = await readChunk(table, cols, column, chunks[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(READ_CONCURRENCY, chunks.length) }, worker));
  return results.flat();
}

async function readChunk(table: string, cols: string, column: string, chunk: string[]): Promise<Row[]> {
  const out: Row[] = [];
  {
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db
        .from(table as TableName)
        .select(cols)
        .in(column, chunk)
        .order('id')
        .range(from, from + 999);
      if (error) throw new Error(error.message);
      const rows = (data as unknown as Row[] | null) ?? [];
      out.push(...rows);
      if (rows.length < 1000) break;
    }
  }
  return out;
}

const ts = (r: Row): string => ((r.captured_at as string) || (r.created_at as string) || '') as string;

/** Earliest timestamp per key. */
function earliestBy(rows: Row[], key: (r: Row) => string): Map<string, string> {
  const m = new Map<string, string>();
  for (const r of rows) {
    const k = key(r);
    const t = ts(r);
    if (!k || !t) continue;
    const prev = m.get(k);
    if (!prev || t < prev) m.set(k, t);
  }
  return m;
}

const byName = (a: { label: string }, b: { label: string }) =>
  a.label.localeCompare(b.label, 'es', { numeric: true });

// ─── Repairs ────────────────────────────────────────────────────────────────

const REPAIR_MANDATORY_TOTAL = REPAIR_STAGE_CATALOG.filter((c) => !c.optional).length;

async function repairCampaigns(windFarmId: string): Promise<ProgressCampaign[]> {
  const { data, error } = await db
    .from('campaign')
    .select('id, name, created_at, quote_id')
    .eq('wind_farm_id', windFarmId)
    .eq('type', 'repair');
  if (error) throw new Error(error.message);
  const camps = (data as Row[] | null) ?? [];
  if (camps.length === 0) return [];

  const quoteIds = camps.map((c) => c.quote_id as string).filter(Boolean);
  const wos = quoteIds.length
    ? await readIn('work_order', 'id, quote_id, blade_side, turbine:turbine_id ( name )', 'quote_id', quoteIds)
    : [];
  const repairs = wos.length
    ? await readIn('repair', 'id, work_order_id, status, completed_at', 'work_order_id', wos.map((w) => w.id as string))
    : [];
  const repairIds = repairs.map((r) => r.id as string);
  // Stages and photos both hang from the repair (repair_photo.repair_id is
  // indexed and always matches its stage's repair), so read them in parallel
  // instead of chaining photos after stages by stage id.
  const [stages, photos] = repairIds.length
    ? await Promise.all([
        readIn('repair_stage', 'id, repair_id, stage_code, optional, enabled', 'repair_id', repairIds),
        readIn('repair_photo', 'id, repair_stage_id, captured_at, created_at', 'repair_id', repairIds),
      ])
    : [[], []];
  const firstPhoto = earliestBy(photos, (p) => p.repair_stage_id as string);

  const repairByWo = new Map(repairs.map((r) => [r.work_order_id as string, r]));
  const stagesByRepair = new Map<string, Row[]>();
  for (const s of stages) {
    const k = s.repair_id as string;
    if (!stagesByRepair.has(k)) stagesByRepair.set(k, []);
    stagesByRepair.get(k)!.push(s);
  }

  return camps.map((c) => {
    const units: ProgressUnit[] = wos
      .filter((w) => w.quote_id === c.quote_id)
      .map((w) => {
        const turbine = ((w.turbine as Row | null)?.name as string) ?? '—';
        const side = (w.blade_side as string) || '';
        const label = side ? `${turbine} · ${side}` : turbine;
        const repair = repairByWo.get(w.id as string);
        if (!repair) return { id: w.id as string, label, total: REPAIR_MANDATORY_TOTAL, doneAt: [], completed: false };
        // Same visibility rule as the web: mandatory + optional groups unlocked.
        const rows = stagesByRepair.get(repair.id as string) ?? [];
        const codes = rows.map((s) => s.stage_code as string);
        let visible: Row[];
        if (isSanPedroV2(codes)) {
          // San Pedro v2: catalog stages only; optional groups count when unlocked.
          const enabledHeader = (g: string) => rows.some((s) => s.stage_code === g && s.enabled !== false);
          visible = rows.filter((s) => {
            const cat = SAN_PEDRO_V2_BY_CODE[s.stage_code as string];
            return !!cat && (!cat.optional || enabledHeader(cat.group!));
          });
        } else {
          visible = rows.filter((s) => s.optional !== true || s.enabled !== false);
        }
        const total = visible.length || REPAIR_MANDATORY_TOTAL;
        const completedAt = repair.status === 'completed' ? ((repair.completed_at as string) || '') : '';
        const doneAt: string[] = [];
        for (const s of visible) {
          const t = firstPhoto.get(s.id as string);
          if (t) doneAt.push(completedAt && completedAt < t ? completedAt : t);
          else if (completedAt) doneAt.push(completedAt);
        }
        return { id: w.id as string, label, total, doneAt, completed: !!completedAt || doneAt.length >= total };
      })
      .sort(byName);
    return {
      id: c.id as string,
      kind: 'repair' as const,
      name: (c.name as string) ?? '',
      path: `/repairs/${c.id}`,
      createdAt: (c.created_at as string) ?? '',
      units,
    };
  });
}

// ─── Cleaning ───────────────────────────────────────────────────────────────

const CLEANING_LEAVES = CLEANING_ZONE_CATALOG.filter((z) => z.isLeaf).map((z) => z.code);

async function cleaningCampaigns(windFarmId: string): Promise<ProgressCampaign[]> {
  const { data, error } = await db
    .from('campaign')
    .select('id, name, created_at, turbine:turbine_id ( name )')
    .eq('wind_farm_id', windFarmId)
    .eq('type', 'cleaning');
  if (error) throw new Error(error.message);
  const rows = (data as Row[] | null) ?? [];
  if (rows.length === 0) return [];
  const photos = await readIn('cleaning_photo', 'id, campaign_id, zone_code, captured_at, created_at', 'campaign_id', rows.map((r) => r.id as string));
  const first = earliestBy(photos, (p) => `${p.campaign_id}|${p.zone_code}`);

  // Cleaning campaigns are one turbine each: group them by campaign name.
  const groups = new Map<string, { createdAt: string; ids: string[]; units: ProgressUnit[] }>();
  for (const r of rows) {
    const id = r.id as string;
    const name = (r.name as string) ?? '';
    const doneAt = CLEANING_LEAVES.map((z) => first.get(`${id}|${z}`)).filter((x): x is string => !!x);
    const unit: ProgressUnit = {
      id,
      label: ((r.turbine as Row | null)?.name as string) ?? '—',
      total: CLEANING_LEAVES.length,
      doneAt,
      completed: doneAt.length >= CLEANING_LEAVES.length,
    };
    const g = groups.get(name) ?? { createdAt: (r.created_at as string) ?? '', ids: [], units: [] };
    if ((r.created_at as string) < g.createdAt) g.createdAt = r.created_at as string;
    g.ids.push(id);
    g.units.push(unit);
    groups.set(name, g);
  }
  return [...groups.entries()].map(([name, g]) => ({
    id: g.ids[0]!,
    kind: 'cleaning' as const,
    name,
    // A single-turbine group opens its cleaning page; else the first turbine.
    path: `/cleaning/${g.ids[0]}`,
    createdAt: g.createdAt,
    units: g.units.sort(byName),
  }));
}

// ─── Hoist certification ────────────────────────────────────────────────────

const HOIST_ITEMS = HOIST_CERT_CATALOG.filter((e) => e.isItem);

async function hoistCampaigns(windFarmId: string): Promise<ProgressCampaign[]> {
  const { data, error } = await db
    .from('campaign')
    .select('id, name, created_at')
    .eq('wind_farm_id', windFarmId)
    .eq('type', 'hoist_certification_group');
  if (error) throw new Error(error.message);
  const parents = (data as Row[] | null) ?? [];
  if (parents.length === 0) return [];
  const kids = await readIn('campaign', 'id, parent_campaign_id, type, turbine:turbine_id ( name )', 'parent_campaign_id', parents.map((p) => p.id as string));
  const children = kids.filter((k) => k.type === 'hoist_certification');
  const ids = children.map((k) => k.id as string);
  const [items, photos] = ids.length
    ? await Promise.all([
        readIn('hoist_cert_item', 'id, campaign_id, item_code, passed, measurement_value, created_at', 'campaign_id', ids),
        readIn('hoist_cert_photo', 'id, campaign_id, item_code, captured_at, created_at', 'campaign_id', ids),
      ])
    : [[], []];
  const firstPhoto = earliestBy(photos, (p) => `${p.campaign_id}|${p.item_code}`);
  const itemRow = new Map(items.map((r) => [`${r.campaign_id}|${r.item_code}`, r]));

  const unitOf = (k: Row): ProgressUnit => {
    const id = k.id as string;
    const at = (code: string, type: string | null): string | undefined => {
      if (type === 'photo') return firstPhoto.get(`${id}|${code}`);
      const r = itemRow.get(`${id}|${code}`);
      if (!r) return undefined;
      const has =
        type === 'check'
          ? r.passed != null
          : r.measurement_value != null && String(r.measurement_value).trim() !== '';
      return has ? ((r.created_at as string) || undefined) : undefined;
    };
    const doneAt: string[] = [];
    let total = 0;
    const brake: string[] = [];
    for (const e of HOIST_ITEMS) {
      const t = at(e.code, e.itemType);
      if (HOIST_BRAKE_ALTERNATIVES.includes(e.code)) {
        if (t) brake.push(t);
        continue;
      }
      total += 1;
      if (t) doneAt.push(t);
    }
    if (HOIST_ITEMS.some((e) => HOIST_BRAKE_ALTERNATIVES.includes(e.code))) {
      total += 1;
      if (brake.length) doneAt.push(brake.sort()[0]!);
    }
    return {
      id,
      label: ((k.turbine as Row | null)?.name as string) ?? '—',
      total,
      doneAt,
      completed: doneAt.length >= total,
    };
  };

  return parents.map((p) => ({
    id: p.id as string,
    kind: 'hoist' as const,
    name: (p.name as string) ?? '',
    path: `/hoist-certification/campaign/${p.id}`,
    createdAt: (p.created_at as string) ?? '',
    units: children.filter((k) => k.parent_campaign_id === p.id).map(unitOf).sort(byName),
  }));
}

// ─── Daily series ───────────────────────────────────────────────────────────

/** Local YYYY-MM-DD of a timestamp. */
export function dayKey(t: string | Date): string {
  const d = typeof t === 'string' ? new Date(t) : t;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Every local day from `from` to `to` (inclusive), as YYYY-MM-DD. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  const [fy, fm, fd] = from.split('-').map(Number);
  const d = new Date(fy!, fm! - 1, fd!);
  for (let i = 0; i < 1000; i++) {
    const k = dayKey(d);
    if (k > to) break;
    out.push(k);
    d.setDate(d.getDate() + 1);
  }
  return out;
}

export type ProgressRange = 'all' | '30' | '7';

/**
 * Days of the charts: from the earliest campaign start / done item (or the
 * last 30 / 7 days) up to today.
 */
export function progressDays(campaigns: ProgressCampaign[], range: ProgressRange): string[] {
  const today = dayKey(new Date());
  const starts = campaigns.flatMap((c) => [c.createdAt, ...c.units.flatMap((u) => u.doneAt)]).filter(Boolean).sort();
  let from = starts.length ? dayKey(starts[0]!) : today;
  if (range !== 'all') {
    const d = new Date();
    d.setDate(d.getDate() - (Number(range) - 1));
    const r = dayKey(d);
    if (r > from) from = r;
  }
  return daysBetween(from, today);
}

/** Progress (0..100) of a set of units at the end of `day`: mean of each unit's %. */
export function progressAt(units: ProgressUnit[], day: string): number {
  if (units.length === 0) return 0;
  let sum = 0;
  for (const u of units) {
    if (u.total <= 0) continue;
    const n = u.doneAt.filter((t) => dayKey(t) <= day).length;
    sum += Math.min(1, n / u.total);
  }
  return Math.round((sum / units.length) * 1000) / 10;
}

/** Number of items done on `day`. */
export function itemsOn(units: ProgressUnit[], day: string): number {
  let n = 0;
  for (const u of units) for (const t of u.doneAt) if (dayKey(t) === day) n += 1;
  return n;
}

/** Units fully finished by the end of `day`. */
export function unitsCompletedBy(units: ProgressUnit[], day: string): number {
  return units.filter((u) => {
    if (!u.completed) return false;
    const last = [...u.doneAt].sort().pop();
    return !last || dayKey(last) <= day;
  }).length;
}

export const campaignProgressService = {
  /** Wind farms with at least one repair, cleaning or hoist campaign. */
  async getWindFarms(): Promise<WindFarmOption[]> {
    const { data, error } = await db
      .from('campaign')
      .select('wind_farm_id, wind_farm:wind_farm_id ( id, name )')
      .in('type', ['repair', 'cleaning', 'hoist_certification_group']);
    if (error) throw new Error(error.message);
    const m = new Map<string, string>();
    for (const r of (data as Row[] | null) ?? []) {
      const wf = r.wind_farm as Row | null;
      if (wf?.id) m.set(wf.id as string, (wf.name as string) ?? '');
    }
    return [...m.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
  },

  /** Repair, cleaning and hoist campaigns of a wind farm with their progress items. */
  async getProgress(windFarmId: string): Promise<Record<ProgressKind, ProgressCampaign[]>> {
    const [repair, cleaning, hoist] = await Promise.all([
      repairCampaigns(windFarmId),
      cleaningCampaigns(windFarmId),
      hoistCampaigns(windFarmId),
    ]);
    const byDate = (a: ProgressCampaign, b: ProgressCampaign) => a.createdAt.localeCompare(b.createdAt);
    return { repair: repair.sort(byDate), cleaning: cleaning.sort(byDate), hoist: hoist.sort(byDate) };
  },
};
