import { supabase } from '@/lib/supabase';
import { fetchInChunks, DEFAULT_CHUNK_SIZE } from '@/utils/chunk';
import type { Report, InspectionReportRow, ReportKind, ReportListRow } from '@/types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

/** Report types whose reference_id is NOT an inspection id. */
const NON_INSPECTION_TYPES = new Set<string>([
  'consolidated',
  'repair',
  'cleaning',
  'hoist_certification',
  'hoist_not_certified',
  'campaign_progress',
  'repair_history',
  'repair_category_xlsx',
]);
/** reference_id = campaign.id */
// 'consolidated' rows are share-link tokens (SharedResults), not files: never
// list them (deleting one would break a shared link).
const LISTED_TYPES = new Set<string>([...NON_INSPECTION_TYPES].filter((t) => t !== 'consolidated'));

const CAMPAIGN_TYPES = new Set<string>([
  'cleaning',
  'hoist_certification',
  'hoist_not_certified',
  'repair_category_xlsx',
]);
/** reference_id = wind_farm.id */
const WIND_FARM_TYPES = new Set<string>(['consolidated', 'campaign_progress', 'repair_history']);

type Rec = Record<string, unknown>;

interface RefInfo {
  asset: string;
  assetId: string;
  subAsset: string;
  subAssetId: string;
  note: string | null;
  link: string | null;
}

const chunked = (ids: string[], fn: (chunk: string[]) => Promise<Rec[]>) =>
  fetchInChunks([...new Set(ids)], DEFAULT_CHUNK_SIZE, fn);

/** Campaign-based references → wind farm / turbine / campaign name + screen. */
async function resolveCampaignRefs(ids: string[]): Promise<Map<string, RefInfo>> {
  const out = new Map<string, RefInfo>();
  const rows = await chunked(ids, async (chunk) => {
    const { data } = await db
      .from('campaign')
      .select('id, name, type, wind_farm:wind_farm_id ( id, name ), turbine:turbine_id ( id, name )')
      .in('id', chunk);
    return (data as Rec[]) ?? [];
  });
  for (const r of rows) {
    const wf = (r.wind_farm as Rec | null) ?? null;
    const tb = (r.turbine as Rec | null) ?? null;
    const id = r.id as string;
    const type = (r.type as string) ?? '';
    let link: string | null = null;
    if (type === 'cleaning') link = `/cleaning/${id}`;
    else if (type === 'hoist_certification_group') link = `/hoist-certification/campaign/${id}`;
    else if (type === 'hoist_certification') link = `/hoist-certification/${id}`;
    else if (type === 'repair') link = `/repairs/${id}`;
    out.set(id, {
      asset: (wf?.name as string) || '—',
      assetId: (wf?.id as string) || '',
      subAsset: (tb?.name as string) || '—',
      subAssetId: (tb?.id as string) || '',
      note: (r.name as string) ?? null,
      link,
    });
  }
  return out;
}

/** Wind-farm-based references. */
async function resolveWindFarmRefs(
  ids: string[],
): Promise<Map<string, { name: string; id: string }>> {
  const out = new Map<string, { name: string; id: string }>();
  const rows = await chunked(ids, async (chunk) => {
    const { data } = await db.from('wind_farm').select('id, name').in('id', chunk);
    return (data as Rec[]) ?? [];
  });
  for (const r of rows) out.set(r.id as string, { id: r.id as string, name: (r.name as string) || '—' });
  return out;
}

/**
 * Repair references (reference_id = repair.id):
 * repair.work_order_id → work_order (turbine_id, quote_id) → turbine + wind farm,
 * and the repair campaign is the campaign with that quote_id.
 */
async function resolveRepairRefs(ids: string[]): Promise<Map<string, RefInfo>> {
  const out = new Map<string, RefInfo>();
  const repairs = await chunked(ids, async (chunk) => {
    const { data } = await db
      .from('repair')
      .select('id, work_order_id, defect:defect_id ( defect_number, defect_identifier )')
      .in('id', chunk);
    return (data as Rec[]) ?? [];
  });
  const woIds = repairs.map((r) => r.work_order_id as string).filter(Boolean);
  const workOrders = await chunked(woIds, async (chunk) => {
    const { data } = await db.from('work_order').select('id, quote_id, turbine_id').in('id', chunk);
    return (data as Rec[]) ?? [];
  });
  const woById = new Map(workOrders.map((w) => [w.id as string, w]));
  const turbineIds = workOrders.map((w) => w.turbine_id as string).filter(Boolean);
  const quoteIds = workOrders.map((w) => w.quote_id as string).filter(Boolean);
  const [turbines, campaigns] = await Promise.all([
    chunked(turbineIds, async (chunk) => {
      const { data } = await db
        .from('turbine')
        .select('id, name, wind_farm:wind_farm_id ( id, name )')
        .in('id', chunk);
      return (data as Rec[]) ?? [];
    }),
    chunked(quoteIds, async (chunk) => {
      const { data } = await db
        .from('campaign')
        .select('id, name, quote_id')
        .eq('type', 'repair')
        .in('quote_id', chunk);
      return (data as Rec[]) ?? [];
    }),
  ]);
  const turbineById = new Map(turbines.map((t) => [t.id as string, t]));
  const campaignByQuote = new Map<string, Rec>();
  for (const c of campaigns) {
    const q = c.quote_id as string;
    if (q && !campaignByQuote.has(q)) campaignByQuote.set(q, c);
  }
  for (const r of repairs) {
    const wo = woById.get(r.work_order_id as string);
    const tb = wo ? turbineById.get(wo.turbine_id as string) : undefined;
    const wf = (tb?.wind_farm as Rec | null) ?? null;
    const camp = wo ? campaignByQuote.get(wo.quote_id as string) : undefined;
    // Several repairs share a campaign/turbine: the defect tells them apart.
    const defect = (r.defect as Rec | null) ?? null;
    const defectLabel = [defect?.defect_number, defect?.defect_identifier]
      .filter(Boolean)
      .join(' ');
    const campName = (camp?.name as string) ?? null;
    out.set(r.id as string, {
      asset: (wf?.name as string) || '—',
      assetId: (wf?.id as string) || '',
      subAsset: (tb?.name as string) || '—',
      subAssetId: (tb?.id as string) || '',
      note: [campName, defectLabel].filter(Boolean).join(' · ') || null,
      link: camp ? `/repairs/${camp.id as string}` : null,
    });
  }
  return out;
}

export const reportsService = {
  /**
   * Every report of the registry: the finalized inspections (same rows as
   * before) plus every other `report` row of any type (repair, cleaning, hoist,
   * campaign progress, ...), resolved to wind farm / turbine / screen.
   */
  async listAllReports(): Promise<ReportListRow[]> {
    const [inspections, otherRes] = await Promise.all([
      reportsService.listFinalizedInspections(),
      db
        .from('report')
        .select('id, type, reference_id, storage_path, filename, generated_at')
        .neq('type', 'inspection')
        .order('generated_at', { ascending: false }),
    ]);
    if (otherRes.error) throw otherRes.error;

    const inspectionRows: ReportListRow[] = inspections.map((r) => ({
      ...r,
      key: `inspection:${r.id}`,
      kind: 'inspection',
      reportId: null,
      referenceId: r.id,
      filename: null,
      link: `/inspections/${r.id}/workflow?step=4`,
      hasDefects: true,
    }));

    const others = ((otherRes.data as Rec[]) ?? []).filter((r) =>
      LISTED_TYPES.has(r.type as string),
    );
    if (others.length === 0) return inspectionRows;

    const refsOf = (pred: (type: string) => boolean) =>
      others.filter((r) => pred(r.type as string)).map((r) => r.reference_id as string);
    // Name resolution is best-effort: a failed lookup shows "—", never hides the report.
    const safe = async <T>(p: Promise<Map<string, T>>) => {
      try {
        return await p;
      } catch (err) {
        console.error('[reports] reference lookup failed:', err);
        return new Map<string, T>();
      }
    };
    const [campaignRefs, windFarmRefs, repairRefs] = await Promise.all([
      safe(resolveCampaignRefs(refsOf((t) => CAMPAIGN_TYPES.has(t)))),
      safe(resolveWindFarmRefs(refsOf((t) => WIND_FARM_TYPES.has(t)))),
      safe(resolveRepairRefs(refsOf((t) => t === 'repair'))),
    ]);

    const otherRows: ReportListRow[] = others.map((r) => {
      const kind = r.type as ReportKind;
      const ref = r.reference_id as string;
      let info: RefInfo | undefined;
      if (CAMPAIGN_TYPES.has(kind)) info = campaignRefs.get(ref);
      else if (kind === 'repair') info = repairRefs.get(ref);
      else {
        const wf = windFarmRefs.get(ref);
        info = {
          asset: wf?.name || '—',
          assetId: wf?.id || '',
          subAsset: '—',
          subAssetId: '',
          note: null,
          link: !wf
            ? null
            : kind === 'campaign_progress'
              ? `/progress?farm=${wf.id}`
              : `/assets-wind/${wf.id}`,
        };
      }
      const storagePath = (r.storage_path as string) ?? null;
      return {
        id: r.id as string,
        key: `report:${r.id as string}`,
        kind,
        reportId: r.id as string,
        referenceId: ref,
        inspectionDate: (r.generated_at as string) ?? '',
        asset: info?.asset ?? '—',
        assetId: info?.assetId ?? '',
        subAsset: info?.subAsset ?? '—',
        subAssetId: info?.subAssetId ?? '',
        type: kind,
        defectsCount: 0,
        hasDefects: false,
        note: info?.note ?? null,
        pdfStoragePath: storagePath && !storagePath.startsWith('pending/') ? storagePath : null,
        filename: (r.filename as string) ?? null,
        link: info?.link ?? null,
      };
    });

    return [...inspectionRows, ...otherRows];
  },

  /**
   * Delete a non-inspection report from the registry: its file in the
   * `reports` bucket + its `report` row. Business data is not touched.
   */
  async deleteRegisteredReport(reportId: string, storagePath: string | null): Promise<void> {
    if (storagePath && !storagePath.startsWith('pending/')) {
      const { error: rmErr } = await supabase.storage.from('reports').remove([storagePath]);
      if (rmErr) console.error('[reports] storage remove failed:', rmErr);
    }
    const { error } = await db.from('report').delete().eq('id', reportId);
    if (error) throw error;
  },

  /**
   * List finalized inspections with asset/subasset/defects data
   * for the Reports page (Skyvisor-style).
   */
  async listFinalizedInspections(): Promise<InspectionReportRow[]> {
    // An inspection is considered "finalized/reportable" if EITHER:
    //   (a) it has at least one record in the `report` table, OR
    //   (b) its stage is 'report'.
    // Relying only on stage='report' is fragile: if the stage update fails
    // silently (panel closed early, etc.) the report row exists but the
    // inspection would never show up. So we combine both sources.

    // 1. Collect the distinct reference_ids that already have a report row.
    const { data: reportRefs, error: refsError } = await supabase
      .from('report')
      .select('reference_id, type');
    if (refsError) throw refsError;

    // Only inspection reports point to inspections (the other types reference
    // campaigns, repairs or wind farms).
    const idsWithReport = Array.from(
      new Set(
        (reportRefs || [])
          .filter((r) => !NON_INSPECTION_TYPES.has(r.type as string))
          .map((r) => r.reference_id)
          .filter(Boolean),
      ),
    );

    // 2. Fetch inspections that are either stage='report' OR have a report row.
    const inspectionSelect = `
        id,
        scheduled_date,
        completed_at,
        stage,
        turbine:turbine_id (
          id,
          name,
          wind_farm:wind_farm_id (
            id,
            name
          )
        ),
        blade:blade_id (
          id,
          position,
          turbine:turbine_id (
            id,
            name,
            wind_farm:wind_farm_id (
              id,
              name
            )
          )
        )
      `;

    const baseQuery = supabase.from('inspection').select(inspectionSelect);

    const filteredQuery =
      idsWithReport.length > 0
        ? // stage = 'report' OR id IN (ids that have a report)
          baseQuery.or(
            `stage.eq.report,id.in.(${idsWithReport.map((id) => `"${id}"`).join(',')})`,
          )
        : baseQuery.eq('stage', 'report');

    const { data: inspections, error: inspError } = await filteredQuery.order(
      'completed_at',
      { ascending: false },
    );

    if (inspError) throw inspError;
    if (!inspections || inspections.length === 0) return [];

    // Get annotation counts per inspection (annotations are the source of truth for defects)
    const inspectionIds = inspections.map((i) => i.id);
    const defectCounts: Record<string, number> = {};
    if (inspectionIds.length > 0) {
      const { data: annotations, error: annError } = await supabase
        .from('annotation')
        .select('inspection_id')
        .in('inspection_id', inspectionIds);

      if (!annError && annotations) {
        for (const a of annotations) {
          defectCounts[a.inspection_id] = (defectCounts[a.inspection_id] || 0) + 1;
        }
      }
    }

    // Get reports (PDFs) linked to these inspections
    const { data: reports, error: repError } = await supabase
      .from('report')
      .select('reference_id, storage_path')
      .in('reference_id', inspectionIds);

    if (repError) throw repError;

    // Map report storage paths by inspection id
    const reportPaths: Record<string, string> = {};
    for (const r of reports || []) {
      reportPaths[r.reference_id] = r.storage_path;
    }

    // Build result rows
    return inspections.map((insp) => {
      const blade = insp.blade as Record<string, unknown> | null | undefined;
      // Prefer the turbine linked directly to the inspection (turbine_id).
      // Fall back to the turbine reached through the blade relation for
      // inspections created per-blade (blade_id set).
      const turbine = ((insp as Record<string, unknown>).turbine ??
        blade?.turbine) as Record<string, unknown> | null | undefined;
      const windFarm = turbine?.wind_farm as Record<string, unknown> | null | undefined;

      return {
        id: insp.id,
        inspectionDate: insp.completed_at || insp.scheduled_date,
        asset: (windFarm?.name as string) || 'Unknown',
        assetId: (windFarm?.id as string) || '',
        subAsset: (turbine?.name as string) || 'Unknown',
        subAssetId: (turbine?.id as string) || '',
        type: 'Blades',
        defectsCount: defectCounts[insp.id] || 0,
        note: null, // No note field in current schema
        pdfStoragePath: reportPaths[insp.id] || null,
      };
    });
  },

  /** Legacy: list generated reports */
  async listReports(): Promise<Report[]> {
    const { data, error } = await supabase
      .from('report')
      .select('*')
      .order('generated_at', { ascending: false });
    if (error) throw error;
    return data as Report[];
  },

  async generateInspectionReport(inspectionId: string) {
    const { data, error } = await supabase.functions.invoke('generate-report', {
      body: { inspectionId },
    });
    if (error) throw error;
    return data;
  },

  async generateFilteredReport(
    inspectionId: string,
    filters: {
      language: string;
      includeDetails: boolean;
      resolvedFilter: 'all' | 'resolved' | 'unresolved';
      categories: number[];
      types: string[];
    },
  ) {
    const { data, error } = await supabase.functions.invoke('generate-report', {
      body: { inspectionId, filters },
    });
    if (error) throw error;
    return data;
  },

  async generateConsolidatedReport(windFarmId: string) {
    const { data, error } = await supabase.functions.invoke('generate-consolidated-report', {
      body: { windFarmId },
    });
    if (error) throw error;
    return data;
  },

  async getDownloadUrl(storagePath: string): Promise<string> {
    // The `reports` bucket is PRIVATE, so a public URL returns a 404.
    // Use a short-lived signed URL instead.
    const { data } = await supabase.storage.from('reports').createSignedUrl(storagePath, 3600);
    return data?.signedUrl ?? '';
  },
};
