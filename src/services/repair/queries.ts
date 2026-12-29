import { supabase } from '@/lib/supabase';
import { REPAIR_STAGE_CATALOG } from '@/constants/repair-stages';
import { fetchInChunks, DEFAULT_CHUNK_SIZE } from '@/utils/chunk';
import type { RepairCampaignStatus } from '@/types';
import { buildCampaignAnnotationCodeMap, isUuid, BLADE_LETTERS as ANNOTATION_BLADE_LETTERS } from '../defectNumbering';
import {  RepairServiceError, type RepairCampaignDetail, type RepairDefect, type RepairDefectNode, type RepairStageRow, type RepairSummary, type RepairTree } from './types';
import { applySignedUrlsToStages, catalogStages, collectPhotoIds, fetchPhotoReportMeta, fetchRepairsForQuote, fetchSelectedPhotoIds, fetchStageFlagsByRepair, fetchStagesForRepair, fetchUploaderByPhotoId,  mapStages, numOrNull, parsePhotosArray,  resolveBladeInfoByDefect, resolveImportedSignedUrls } from './helpers';


export const repairQueries = {
  /**
   * Get the repair campaign header data with turbine + wind farm.
   * (campaign + turbine + wind farm only — no photo access here.)
   */
  async getRepairCampaign(campaignId: string): Promise<RepairCampaignDetail> {
    const { data, error } = await supabase
      .from('campaign')
      .select(`
        id, name, status, quote_id, created_at, updated_at, wind_farm_id, turbine_id,
        wind_farm:wind_farm_id ( id, name, location ),
        turbine:turbine_id ( id, name, model )
      `)
      .eq('id', campaignId)
      .single();

    if (error || !data) {
      throw new RepairServiceError(error?.message || 'Repair campaign not found', error?.code);
    }

    const r = data as Record<string, unknown>;
    const wf = (r.wind_farm as Record<string, unknown>) ?? {};
    const turbine = (r.turbine as Record<string, unknown>) ?? {};

    return {
      id: r.id as string,
      name: r.name as string,
      status: ((r.status as string) ?? 'repair_open') as RepairCampaignStatus,
      createdAt: r.created_at as string,
      updatedAt: r.updated_at as string,
      quoteId: (r.quote_id as string) ?? null,
      windFarmId: r.wind_farm_id as string,
      windFarmName: (wf.name as string) ?? null,
      windFarmLocation: (wf.location as string) ?? null,
      turbineId: (r.turbine_id as string) ?? null,
      turbineName: (turbine.name as string) ?? null,
      turbineModel: (turbine.model as string) ?? null,
    };
  },
  /**
   * Build the full repair tree using the official RPCs:
   *   1. campaign.quote_id
   *   2. get_repairs_for_quote(quoteId)        → one node per repair/defect
   *   3. get_repair_photos_by_stage(repairId)  → the 11 stages + photos[]
   *
   * Photos come EXCLUSIVELY from the RPCs (repair_photo), never inspection_photo.
   * Selection state (metadata.selected_for_report) is resolved from repair_photo
   * by photo_id, since the read-only RPCs don't expose metadata.
   */
  async getRepairTree(campaignId: string): Promise<RepairTree> {
    // 1. Campaign → quote_id.
    const { data: campaign, error } = await supabase
      .from('campaign')
      .select('quote_id')
      .eq('id', campaignId)
      .single();

    if (error || !campaign) {
      throw new RepairServiceError(error?.message || 'Repair campaign not found', error?.code);
    }

    const quoteId = (campaign.quote_id as string) ?? null;
    if (!quoteId) return [];

    // 2. ALL work_orders of the quote (one per defect of the campaign).
    const { data: woRows, error: woErr } = await supabase
      .from('work_order')
      .select('id, defect_id, turbine_id, blade_side')
      .eq('quote_id', quoteId);
    if (woErr) throw new RepairServiceError(woErr.message, woErr.code);

    const workOrders = ((woRows as unknown[]) ?? []).map((w) => {
      const r = w as Record<string, unknown>;
      return {
        id: r.id as string,
        defectId: (r.defect_id as string) ?? null,
        turbineId: (r.turbine_id as string) ?? null,
        bladeSide: (r.blade_side as string) ?? null,
      };
    });
    if (workOrders.length === 0) return [];

    const workOrderIds = workOrders.map((w) => w.id).filter(Boolean);
    const defectIds = [
      ...new Set(workOrders.map((w) => w.defectId).filter((id): id is string => Boolean(id))),
    ];

    // 3-8 are independent request chains, so they run IN PARALLEL instead of
    // one after another (the sequential waterfall took ~12 round trips):
    //   repairs → (stages RPC per repair ∥ stage flags) → (photo meta ∥ uploaders)
    //   defects → campaign annotation numbering
    //   blade info per defect
    //   turbine names
    // Results are identical; only the request order changed.

    // 3. Repairs of those work_orders → Map<work_order_id, repairRow>.
    const repairByWorkOrder = new Map<string, Record<string, unknown>>();
    const loadRepairs = async () => {
      if (workOrderIds.length === 0) return;
      const repairRows = await fetchInChunks(
        workOrderIds,
        DEFAULT_CHUNK_SIZE,
        async (chunk) => {
          const { data, error: repErr } = await supabase
            .from('repair')
            .select(
              'id, work_order_id, defect_id, status, technician_id, start_category, final_category, assigned_technician_id, progress_percent, blade_color',
            )
            .in('work_order_id', chunk);
          if (repErr) throw new RepairServiceError(repErr.message, repErr.code);
          return ((data as unknown[]) ?? []) as Record<string, unknown>[];
        },
      );
      for (const rr of repairRows) {
        const r = rr as Record<string, unknown>;
        const woId = r.work_order_id as string;
        if (woId && !repairByWorkOrder.has(woId)) repairByWorkOrder.set(woId, r);
      }
    };

    // 4. Real defect rows → Map<defect_id, defectRow>.
    const defectById = new Map<string, Record<string, unknown>>();
    const loadDefects = async () => {
      if (defectIds.length === 0) return;
      const defectRows = await fetchInChunks(defectIds, DEFAULT_CHUNK_SIZE, async (chunk) => {
        const { data, error: defErr } = await supabase
          .from('defect')
          .select(
            'id, type, severity, side, distance_from_root, width_cm, height_cm, description, inspection_id, created_at, defect_number, defect_identifier',
          )
          .in('id', chunk);
        if (defErr) throw new RepairServiceError(defErr.message, defErr.code);
        return ((data as unknown[]) ?? []) as Record<string, unknown>[];
      });
      for (const dr of defectRows) {
        const r = dr as Record<string, unknown>;
        defectById.set(r.id as string, r);
      }
    };

    // 5. Blade position + correlative (A27/A28/B4...) resolved via the SHARED
    //    numbering module, so the repair workflow shows EXACTLY the same code as
    //    the quote (the source of truth). The numbering counts ALL annotations
    //    of the whole campaign; the defect ↔ annotation link is
    //    `defect.description` = annotation.id (a 36-char UUID).
    //
    //    We seed buildCampaignAnnotationCodeMap with the inspection ids of the
    //    repair's defects; the function expands to the full campaign internally.
    const loadDefectsAndNumbering = async () => {
      await loadDefects();
      const repairInspectionIds = [
        ...new Set(
          [...defectById.values()]
            .map((d) => (d.inspection_id as string) ?? '')
            .filter(Boolean),
        ),
      ];
      return repairInspectionIds.length > 0
        ? await buildCampaignAnnotationCodeMap(repairInspectionIds)
        : { codeMap: new Map<string, string>(), bladeMap: new Map<string, string>() };
    };

    // Reverse map blade letter (A/B/C) → position (1/2/3) to keep bladePosition
    // consistent with the annotation-derived code.
    const positionByLetter = new Map<string, number>();
    for (const [pos, letter] of Object.entries(ANNOTATION_BLADE_LETTERS)) {
      positionByLetter.set(letter, Number(pos));
    }

    /**
     * Resolve { defectNumber, bladePosition } for a defect, preferring the
     * shared annotation numbering (A27/A28) and falling back to the per-defect
     * resolver when the defect has no valid annotation link.
     */
    const numberingForDefect = (
      defectId: string | null,
    ): { defectNumber: string | null; bladePosition: number } => {
      const fallback = defectId ? bladeInfoByDefect.get(defectId) : undefined;
      const defectRow = defectId ? defectById.get(defectId) : undefined;
      const annId = (defectRow?.description as string) ?? '';

      // SOURCE OF TRUTH: defect.defect_number persisted by the recompute RPC.
      // When present, derive the blade position from its letter prefix so the
      // label matches the code (e.g. "A27" → blade A). Fall through to the
      // runtime annotation numbering only when the column is null (older
      // defects not yet recomputed), preserving the previous behaviour.
      const persisted = (defectRow?.defect_number as string) ?? null;
      if (persisted) {
        const letter = persisted.charAt(0);
        const pos = positionByLetter.get(letter);
        return {
          defectNumber: persisted,
          bladePosition: pos ?? fallback?.bladePosition ?? 0,
        };
      }

      if (annId && isUuid(annId)) {
        const code = annotationCodeMap.get(annId);
        if (code) {
          const letter = annotationBladeMap.get(annId);
          const pos = letter ? positionByLetter.get(letter) : undefined;
          return {
            defectNumber: code,
            bladePosition: pos ?? fallback?.bladePosition ?? 0,
          };
        }
      }
      return {
        defectNumber: fallback?.defectNumber ?? null,
        bladePosition: fallback?.bladePosition ?? 0,
      };
    };

    // 6. Turbine names for the turbines referenced by the work_orders.
    const turbineNameById = new Map<string, string>();
    const turbineIds = [
      ...new Set(workOrders.map((w) => w.turbineId).filter((id): id is string => Boolean(id))),
    ];
    const loadTurbines = async () => {
      if (turbineIds.length === 0) return;
      const turbineRows = await fetchInChunks(turbineIds, DEFAULT_CHUNK_SIZE, async (chunk) => {
        const { data } = await supabase.from('turbine').select('id, name').in('id', chunk);
        return ((data as unknown[]) ?? []) as Record<string, unknown>[];
      });
      for (const tr of turbineRows) {
        const r = tr as Record<string, unknown>;
        turbineNameById.set(r.id as string, (r.name as string) ?? '');
      }
    };

    // 7. Stages+photos only for work_orders that HAVE a repair (one RPC per
    //    repair, in parallel) ∥ 7b. optional-group flags (optional/enabled/z1/z2)
    //    read DIRECTLY from repair_stage — the RPC doesn't return these columns.
    //    Both only need the repair ids. Then 8 (selection/report order) ∥ 8b
    //    (uploader names), which only need the photo ids.
    const stagesByRepair = new Map<string, RepairStageRow[]>();
    let stageFlagsByRepair: Awaited<ReturnType<typeof fetchStageFlagsByRepair>> = new Map();
    let selectedIds: Awaited<ReturnType<typeof fetchPhotoReportMeta>>['selectedIds'] = new Set();
    let reportOrderById: Awaited<ReturnType<typeof fetchPhotoReportMeta>>['reportOrderById'] =
      new Map();
    let uploaderByPhotoId: Awaited<ReturnType<typeof fetchUploaderByPhotoId>> = new Map();
    const loadRepairChain = async () => {
      await loadRepairs();
      const repairIds = [...repairByWorkOrder.values()].map((r) => r.id as string);
      const [, flags] = await Promise.all([
        Promise.all(
          repairIds.map(async (repairId) => {
            stagesByRepair.set(repairId, await fetchStagesForRepair(repairId));
          }),
        ),
        fetchStageFlagsByRepair(repairIds),
      ]);
      stageFlagsByRepair = flags;
      const allPhotoIds: string[] = [];
      for (const rows of stagesByRepair.values()) {
        allPhotoIds.push(...collectPhotoIds(rows));
      }
      const [meta, uploaders] = await Promise.all([
        fetchPhotoReportMeta(allPhotoIds),
        fetchUploaderByPhotoId(allPhotoIds),
      ]);
      selectedIds = meta.selectedIds;
      reportOrderById = meta.reportOrderById;
      uploaderByPhotoId = uploaders;
    };

    const [annotationMaps, bladeInfoByDefect] = await Promise.all([
      loadDefectsAndNumbering(),
      // Fallback (per-defect counting from 1) ONLY for defects whose description
      // is not a valid annotation UUID, so we never lose a number.
      resolveBladeInfoByDefect(defectIds),
      loadTurbines(),
      loadRepairChain(),
    ]);
    const { codeMap: annotationCodeMap, bladeMap: annotationBladeMap } = annotationMaps;

    // 9. Build one node per work_order (i.e. per defect of the campaign),
    //    keeping the defect's created_at alongside for the final ordering.
    const built = workOrders.map((wo) => {
      const repairRow = repairByWorkOrder.get(wo.id);
      const defectRow = wo.defectId ? defectById.get(wo.defectId) : undefined;
      const numbering = numberingForDefect(wo.defectId);

      const repairId = repairRow ? (repairRow.id as string) : null;
      const repairStatus = repairRow ? ((repairRow.status as string) ?? null) : null;
      const stages = repairId
        ? mapStages(
            repairId,
            stagesByRepair.get(repairId) ?? [],
            selectedIds,
            uploaderByPhotoId,
            stageFlagsByRepair.get(repairId),
            reportOrderById,
          )
        : catalogStages();

      const defect: RepairDefect = {
        id: wo.defectId ?? wo.id,
        type: (defectRow?.type as string) ?? 'other',
        severity: Number(defectRow?.severity) || 0,
        side: (defectRow?.side as string) ?? wo.bladeSide ?? null,
        distanceFromRoot: Number(defectRow?.distance_from_root) || 0,
        widthCm: defectRow?.width_cm != null ? Number(defectRow.width_cm) : null,
        heightCm: defectRow?.height_cm != null ? Number(defectRow.height_cm) : null,
        description: (defectRow?.description as string) ?? null,
        bladePosition: numbering.bladePosition,
        bladeSerial: wo.defectId ? (bladeInfoByDefect.get(wo.defectId)?.bladeSerial ?? null) : null,
        defectNumber: numbering.defectNumber,
        defectIdentifier: (defectRow?.defect_identifier as string) ?? null,
        turbineName: wo.turbineId ? (turbineNameById.get(wo.turbineId) ?? null) : null,
      };

      const node: RepairDefectNode = {
        defect,
        repairId,
        workOrderId: wo.id,
        repairStatus,
        technicianName: null,
        startCategory: repairRow ? numOrNull(repairRow.start_category) : null,
        finalCategory: repairRow ? numOrNull(repairRow.final_category) : null,
        assignedTechnicianId: repairRow ? ((repairRow.assigned_technician_id as string) ?? null) : null,
        progressPercent: repairRow ? numOrNull(repairRow.progress_percent) : null,
        bladeColor: repairRow ? ((repairRow.blade_color as string) || null) : null,
        stages: stages.length > 0 ? stages : catalogStages(),
      };
      return { node, createdAt: (defectRow?.created_at as string) ?? '' };
    });

    // 9b. Imported photos live in the PRIVATE 'asset-documents' bucket (path
    //     starts with 'inspection-imports/') and need a SIGNED url, unlike the
    //     native repair photos in the PUBLIC 'inspection-photos' bucket. Collect
    //     every imported storage/thumbnail path across all stages and resolve
    //     their signed URLs in ONE batched call, then patch the photos in place.
    const importedPaths: (string | null)[] = [];
    for (const { node } of built) {
      for (const stage of node.stages) {
        for (const photo of stage.photos) {
          importedPaths.push(photo.storagePath, photo.thumbnailPath);
        }
      }
    }
    const signedByPath = await resolveImportedSignedUrls(importedPaths);
    for (const { node } of built) {
      applySignedUrlsToStages(node.stages, signedByPath);
    }

    // 10. Order by (bladePosition, defect.created_at) for correlative consistency.
    built.sort((a, b) => {
      const posDiff = a.node.defect.bladePosition - b.node.defect.bladePosition;
      if (posDiff !== 0) return posDiff;
      return a.createdAt.localeCompare(b.createdAt);
    });

    return built.map((b) => b.node);
  },
  /**
   * Aggregate summary for the repair row in the campaigns panel:
   * defects (= repairs from get_repairs_for_quote), total repair photos
   * (sum of total_photos), and completion (any repair_status='completed').
   * Stage-level progress is derived from get_repair_photos_by_stage.
   */
  async getRepairSummary(campaignId: string): Promise<RepairSummary> {
    const { data: campaign } = await supabase
      .from('campaign')
      .select('quote_id, turbine:turbine_id ( name )')
      .eq('id', campaignId)
      .single();

    const turbineName =
      ((campaign?.turbine as Record<string, unknown> | null)?.name as string) ?? null;

    const quoteId = (campaign?.quote_id as string) ?? null;

    // defectsCount = ALL defects of the campaign (one work_order per defect),
    // not only those that already have a repair row.
    let defectsCount = 0;
    if (quoteId) {
      const { data: woRows, error: woErr } = await supabase
        .from('work_order')
        .select('id')
        .eq('quote_id', quoteId);
      if (woErr) throw new RepairServiceError(woErr.message, woErr.code);
      defectsCount = ((woRows as unknown[]) ?? []).length;
    }

    // Photos + completion are still derived from the existing repairs.
    const repairs = await fetchRepairsForQuote(quoteId);
    // Only the MANDATORY stages count toward progress: optional groups
    // (Interior lamination / Core installation) only exist when the technician
    // enables them, so they must not inflate the denominator.
    const mandatoryStageCount = REPAIR_STAGE_CATALOG.filter((c) => !c.optional).length;
    const totalStages = (defectsCount > 0 ? defectsCount : 1) * mandatoryStageCount;

    let photosCount = 0;
    let hasCompletedRepair = false;
    for (const repair of repairs) {
      photosCount += Number(repair.total_photos) || 0;
      if ((repair.repair_status as string) === 'completed') hasCompletedRepair = true;
    }

    // Per-stage detail (stages with photos + selection count) from the RPC.
    let stagesWithPhotos = 0;
    const allPhotoIds: string[] = [];
    if (defectsCount > 0) {
      const repairIds = repairs.map((r) => r.repair_id).filter(Boolean);
      const [stageRowsByRepair, stageFlagsByRepair] = await Promise.all([
        Promise.all(repairs.map((r) => fetchStagesForRepair(r.repair_id))),
        // Optional/enabled flags come from repair_stage (the RPC omits them),
        // so disabled optional groups don't inflate the progress numerator.
        fetchStageFlagsByRepair(repairIds),
      ]);
      repairs.forEach((repair, i) => {
        const rows = stageRowsByRepair[i] ?? [];
        const flags = stageFlagsByRepair.get(repair.repair_id);
        for (const stage of rows) {
          // Skip disabled optional stages so they don't count toward progress
          // (same visibility rule as the tree/report). Flags from repair_stage.
          const f = flags?.get(stage.stage_code ?? '');
          const optional = f?.optional === true;
          const enabled = f == null ? true : f.enabled;
          if (optional && !enabled) continue;
          const photos = parsePhotosArray(stage.photos);
          if (photos.length > 0) stagesWithPhotos += 1;
          for (const p of photos) {
            const id = p.photo_id as string | undefined;
            if (id) allPhotoIds.push(id);
          }
        }
      });
    }

    const selectedIds = await fetchSelectedPhotoIds(allPhotoIds);
    const selectedCount = selectedIds.size;

    return {
      turbineName,
      photosCount,
      selectedCount,
      defectsCount,
      stagesWithPhotos,
      totalStages,
      stagesProgressPercent:
        totalStages > 0 ? Math.round((stagesWithPhotos / totalStages) * 100) : 0,
      viewedPercent: 0,
      hasCompletedRepair,
    };
  },
};
