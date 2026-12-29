import { supabase } from '@/lib/supabase';

// Some tables (repair, report) are not fully covered by the generated types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export interface DashboardKpis {
  windFarms: number;
  turbines: number;
  totalPowerKw: number;
  openDefects: number;
  criticalOpenDefects: number;
  /** Open (unresolved) defects per severity 1..5. */
  openBySeverity: { severity: number; count: number }[];
  /** Repairs per status (completed / in_progress / not_repaired / ...). */
  repairsByStatus: { status: string; count: number }[];
  reports: number;
}

/** Severity at/above which a defect is considered critical. */
export const CRITICAL_SEVERITY = 4;

async function count(query: Promise<{ count: number | null; error: unknown }>): Promise<number> {
  const { count: n, error } = await query;
  if (error) throw error;
  return n ?? 0;
}

export const dashboardKpiService = {
  /**
   * Headline numbers of the dashboard. Every query runs in parallel and
   * respects RLS (each user sees the totals of the wind farms they can access).
   */
  async getKpis(): Promise<DashboardKpis> {
    const [windFarms, turbineRows, defectRows, repairRows, reports] = await Promise.all([
      count(db.from('wind_farm').select('id', { count: 'exact', head: true })),
      db.from('turbine').select('power_kw'),
      db.from('defect').select('severity').eq('resolved', false),
      db.from('repair').select('status'),
      // 'consolidated' rows are share-link tokens, not generated reports.
      count(db.from('report').select('id', { count: 'exact', head: true }).neq('type', 'consolidated')),
    ]);
    for (const r of [turbineRows, defectRows, repairRows]) if (r.error) throw r.error;

    const turbines = (turbineRows.data as { power_kw: number | null }[]) ?? [];
    const defects = (defectRows.data as { severity: number | null }[]) ?? [];
    const repairs = (repairRows.data as { status: string | null }[]) ?? [];

    const bySeverity = new Map<number, number>();
    for (const d of defects) {
      const s = d.severity ?? 0;
      if (s >= 1 && s <= 5) bySeverity.set(s, (bySeverity.get(s) ?? 0) + 1);
    }
    const byStatus = new Map<string, number>();
    for (const r of repairs) {
      const s = r.status ?? 'unknown';
      byStatus.set(s, (byStatus.get(s) ?? 0) + 1);
    }

    return {
      windFarms,
      turbines: turbines.length,
      totalPowerKw: turbines.reduce((sum, t) => sum + (t.power_kw ?? 0), 0),
      openDefects: defects.length,
      criticalOpenDefects: defects.filter((d) => (d.severity ?? 0) >= CRITICAL_SEVERITY).length,
      openBySeverity: [1, 2, 3, 4, 5].map((severity) => ({ severity, count: bySeverity.get(severity) ?? 0 })),
      repairsByStatus: [...byStatus.entries()].map(([status, n]) => ({ status, count: n })),
      reports,
    };
  },
};
