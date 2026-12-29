import { supabase } from '@/lib/supabase';
import type { HoistCertificationStatus } from '@/types';
import type { TablesUpdate } from '@/types/supabase';
import { HoistCertificationServiceError, type HoistCampaignDetail, type HoistDetails, type HoistLabelPhoto, type HoistSummary, type HoistTree } from './types';
import { allItems, applyUploaders, buildTree, collectPhotoIds, fetchItemsForCampaign, fetchPhotoReportMeta, fetchSelectedPhotoIds, fetchUploaderByPhotoId, hoistTreeCompleteness, publicUrl } from './helpers';

export const hoistCampaignApi = {
  /**
   * Get the hoist-certification campaign header with turbine + wind farm. Same
   * campaign table shape as cleaning (type='hoist_certification').
   */
  async getHoistCampaign(campaignId: string): Promise<HoistCampaignDetail> {
    const { data, error } = await supabase
      .from('campaign')
      .select(`
        id, name, status, created_at, updated_at, wind_farm_id, turbine_id,
        report_comment, report_recommendation, hoist_details,
        wind_farm:wind_farm_id ( id, name, location ),
        turbine:turbine_id ( id, name, model )
      `)
      .eq('id', campaignId)
      .single();

    if (error || !data) {
      throw new HoistCertificationServiceError(
        error?.message || 'Hoist certification campaign not found',
        error?.code,
      );
    }

    const r = data as Record<string, unknown>;
    const wf = (r.wind_farm as Record<string, unknown>) ?? {};
    const turbine = (r.turbine as Record<string, unknown>) ?? {};

    return {
      id: r.id as string,
      name: r.name as string,
      status: ((r.status as string) ?? 'hoist_open') as HoistCertificationStatus,
      createdAt: r.created_at as string,
      updatedAt: r.updated_at as string,
      windFarmId: r.wind_farm_id as string,
      windFarmName: (wf.name as string) ?? null,
      windFarmLocation: (wf.location as string) ?? null,
      turbineId: (r.turbine_id as string) ?? null,
      turbineName: (turbine.name as string) ?? null,
      turbineModel: (turbine.model as string) ?? null,
      reportComment: (r.report_comment as string) ?? null,
      reportRecommendation: (r.report_recommendation as string) ?? null,
      hoistDetails: (r.hoist_details as HoistDetails) ?? null,
    };
  },
  /**
   * Merge fields into campaign.hoist_details (reads first so other keys are
   * kept). Empty strings are stored as null.
   */
  async setHoistDetails(campaignId: string, patch: Partial<HoistDetails>): Promise<void> {
    const { data, error: readErr } = await supabase
      .from('campaign')
      .select('hoist_details')
      .eq('id', campaignId)
      .single();
    if (readErr) throw new HoistCertificationServiceError(readErr.message, readErr.code);
    const clean = Object.fromEntries(
      Object.entries(patch).map(([k, v]) => [k, typeof v === 'string' && !v.trim() ? null : v]),
    );
    const next = { ...((data?.hoist_details as HoistDetails) ?? {}), ...clean };
    const { error } = await supabase.from('campaign').update({ hoist_details: next }).eq('id', campaignId);
    if (error) throw new HoistCertificationServiceError(error.message, error.code);
  },
  /** Hoist label photos (prep_etiqueta_polipasto): first one + all URLs, or null. */
  async getLabelPhoto(campaignId: string): Promise<HoistLabelPhoto | null> {
    const { data, error } = await supabase
      .from('hoist_cert_photo')
      .select('storage_path, uploaded_at, captured_at, capture_order')
      .eq('campaign_id', campaignId)
      .eq('item_code', 'prep_etiqueta_polipasto')
      .order('capture_order', { ascending: true });
    if (error) return null;
    const rows = ((data as Array<Record<string, unknown>> | null) ?? []).filter((r) => r.storage_path);
    const row = rows[0];
    if (!row) return null;
    return {
      url: publicUrl(row.storage_path as string),
      urls: rows.map((r) => publicUrl(r.storage_path as string)),
      uploadedAt: ((row.uploaded_at ?? row.captured_at) as string) ?? null,
    };
  },
  /** Save the comment or the recommendation of the certification (empty = clear). */
  async setReportText(
    campaignId: string,
    field: 'report_comment' | 'report_recommendation',
    value: string,
  ): Promise<void> {
    const v = value.trim() ? value.trim() : null;
    const { error } = await supabase.from('campaign').update({ [field]: v } as TablesUpdate<'campaign'>).eq('id', campaignId);
    if (error) throw new HoistCertificationServiceError(error.message, error.code);
  },
  /**
   * Build the full hoist-certification tree (STEPS → groups → typed items) via
   * the read-only RPC get_hoist_cert_items. Photos resolve to PUBLIC urls.
   * Selection state (metadata.selected_for_report) is resolved from
   * hoist_cert_photo by photo_id. Degrades to the empty catalog skeleton when
   * the mobile RPC/tables aren't available yet.
   */
  async getHoistTree(campaignId: string): Promise<HoistTree> {
    const itemRows = await fetchItemsForCampaign(campaignId);
    const photoIds = collectPhotoIds(itemRows);
    const { selectedIds, reportOrderById } = await fetchPhotoReportMeta(photoIds);
    const tree = buildTree(itemRows, selectedIds, reportOrderById);
    applyUploaders(tree, await fetchUploaderByPhotoId(photoIds));
    return tree;
  },
  /**
   * Aggregate summary for the hoist-certification row in the campaigns panel:
   * turbine name, total photos, selected photos, item progress and check tally.
   * Degrades to zeros (over the catalog total) when there's no data yet.
   */
  async getHoistSummary(campaignId: string): Promise<HoistSummary> {
    const { data: campaign } = await supabase
      .from('campaign')
      .select('turbine:turbine_id ( name )')
      .eq('id', campaignId)
      .single();
    const turbineName =
      ((campaign?.turbine as Record<string, unknown> | null)?.name as string) ?? null;

    const itemRows = await fetchItemsForCampaign(campaignId);
    const photoIds = collectPhotoIds(itemRows);
    const selectedIds = await fetchSelectedPhotoIds(photoIds);
    const tree = buildTree(itemRows, selectedIds);

    const items = allItems(tree);
    const completeness = hoistTreeCompleteness(tree);
    const totalItems = completeness.total;
    const itemsWithData = completeness.done;
    let photosCount = 0;
    let selectedCount = 0;
    let checksPassed = 0;
    let checksEvaluated = 0;
    for (const item of items) {
      // Only photo-capture items carry photos (verification items show none).
      const shown = item.itemType === 'photo' ? item.photos : [];
      photosCount += shown.length;
      selectedCount += shown.filter((p) => p.hoistSelected).length;
      if (item.itemType === 'check' && item.passed !== null) {
        checksEvaluated += 1;
        if (item.passed) checksPassed += 1;
      }
    }

    return {
      turbineName,
      photosCount,
      selectedCount,
      itemsWithData,
      totalItems,
      itemsProgressPercent:
        totalItems > 0 ? Math.round((itemsWithData / totalItems) * 100) : 0,
      checksPassed,
      checksEvaluated,
      viewedPercent: 0,
    };
  },
  /** Update the hoist-certification campaign workflow status. */
  /**
   * Set (or clear) the value of a web-editable item from the web, before the
   * report is generated. Upserts the hoist_cert_item row keyed by
   * (campaign_id, item_code), so it works whether or not the mobile app already
   * sent it; an empty value clears it. RLS allows technician/inspector/admin/
   * supervisor to write.
   */
  async setItemValue(campaignId: string, itemCode: string, value: string | null): Promise<void> {
    const v = value?.trim() ? value.trim() : null;
    const { error } = await supabase
      .from('hoist_cert_item')
      .upsert(
        { campaign_id: campaignId, item_code: itemCode, item_type: 'measurement', measurement_value: v },
        { onConflict: 'campaign_id,item_code' },
      );
    if (error) throw new HoistCertificationServiceError(error.message, error.code);
  },
  /**
   * Set (or clear with null) the cumple / no cumple result of a check item from
   * the web. Same upsert as setItemValue (keyed by campaign_id, item_code), so
   * it overrides what the mobile app sent.
   */
  async setItemPassed(campaignId: string, itemCode: string, passed: boolean | null): Promise<void> {
    const { error } = await supabase
      .from('hoist_cert_item')
      .upsert(
        { campaign_id: campaignId, item_code: itemCode, item_type: 'check', passed },
        { onConflict: 'campaign_id,item_code' },
      );
    if (error) throw new HoistCertificationServiceError(error.message, error.code);
  },
  async updateHoistStatus(
    campaignId: string,
    status: HoistCertificationStatus,
  ): Promise<void> {
    const { error } = await supabase.from('campaign').update({ status }).eq('id', campaignId);
    if (error) throw new HoistCertificationServiceError(error.message, error.code);
  },
};
