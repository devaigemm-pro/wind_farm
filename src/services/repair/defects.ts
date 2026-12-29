import { supabase } from '@/lib/supabase';
import { fullName } from '@/utils/fullName';
import type { RepairCampaignStatus } from '@/types';
import type { TablesUpdate } from '@/types/supabase';
import {  RepairServiceError,       type Technician } from './types';


export const repairDefects = {
  /**
   * Permanently delete a defect from a repair campaign. The tree is driven by
   * work_order, not defect, so we delete the whole chain children→parents:
   *   repair_photo → repair_stage → repair → work_order → quote_item → defect.
   * repair/repair_stage/repair_photo belong to the mobile team and are NOT
   * guaranteed to cascade, so they're deleted explicitly by repair_id.
   */
  async deleteRepairDefect({
    workOrderId,
    repairId,
    defectId,
  }: {
    workOrderId: string | null;
    repairId: string | null;
    defectId: string | null;
  }): Promise<void> {
    if (repairId) {
      const { error: photoErr } = await supabase
        .from('repair_photo')
        .delete()
        .eq('repair_id', repairId);
      if (photoErr) throw new RepairServiceError(photoErr.message, photoErr.code);

      const { error: stageErr } = await supabase
        .from('repair_stage')
        .delete()
        .eq('repair_id', repairId);
      if (stageErr) throw new RepairServiceError(stageErr.message, stageErr.code);

      const { error: repairErr } = await supabase
        .from('repair')
        .delete()
        .eq('id', repairId);
      if (repairErr) throw new RepairServiceError(repairErr.message, repairErr.code);
    }

    if (workOrderId) {
      if (defectId) {
        const { error: quoteItemErr } = await supabase
          .from('quote_item')
          .delete()
          .eq('defect_id', defectId);
        if (quoteItemErr) throw new RepairServiceError(quoteItemErr.message, quoteItemErr.code);
      }

      const { error: woErr } = await supabase
        .from('work_order')
        .delete()
        .eq('id', workOrderId);
      if (woErr) throw new RepairServiceError(woErr.message, woErr.code);
    }

    if (defectId) {
      const { error: defectErr } = await supabase
        .from('defect')
        .delete()
        .eq('id', defectId);
      if (defectErr) throw new RepairServiceError(defectErr.message, defectErr.code);
    }
  },
  /**
   * Update a defect's editable fields (type, defect_number, defect_identifier)
   * with a DIRECT update on the `defect` table.
   *
   * Unlike defectsService.updateDefect, this does NOT run
   * recomputeDefectNumbersForInspection, so a manually edited defect_number
   * stays FIXED (it is not recalculated from the annotation numbering). Only the
   * three columns provided are written; undefined fields are left untouched.
   */
  async updateDefectFields(
    defectId: string,
    fields: {
      type?: string;
      defectNumber?: string | null;
      defectIdentifier?: string | null;
      severity?: number | null;
    },
  ): Promise<void> {
    const patch: Record<string, unknown> = {};
    if (fields.type !== undefined) patch.type = fields.type;
    if (fields.defectNumber !== undefined) patch.defect_number = fields.defectNumber;
    if (fields.defectIdentifier !== undefined) patch.defect_identifier = fields.defectIdentifier;
    if (fields.severity !== undefined) patch.severity = fields.severity;
    if (Object.keys(patch).length === 0) return;

    const { error } = await supabase.from('defect').update(patch as TablesUpdate<'defect'>).eq('id', defectId);
    if (error) throw new RepairServiceError(error.message, error.code);
  },
  /**
   * Update a repair's progress fields (start/final category, assigned
   * technician, progress %) with a DIRECT update on the `repair` row (same
   * pattern as updateDefectFields — no recompute). Only the fields explicitly
   * provided (not undefined) are written; undefined fields are left untouched.
   */
  async updateRepairProgress(
    repairId: string,
    fields: {
      startCategory?: number | null;
      finalCategory?: number | null;
      assignedTechnicianId?: string | null;
      progressPercent?: number | null;
    },
  ): Promise<void> {
    const patch: Record<string, unknown> = {};
    if (fields.startCategory !== undefined) patch.start_category = fields.startCategory;
    if (fields.finalCategory !== undefined) patch.final_category = fields.finalCategory;
    if (fields.assignedTechnicianId !== undefined)
      patch.assigned_technician_id = fields.assignedTechnicianId;
    if (fields.progressPercent !== undefined) patch.progress_percent = fields.progressPercent;
    if (Object.keys(patch).length === 0) return;

    const { error } = await supabase.from('repair').update(patch as TablesUpdate<'repair'>).eq('id', repairId);
    if (error) throw new RepairServiceError(error.message, error.code);
  },
  /**
   * Reopen a SINGLE finished defect: set its `repair` row status back to
   * 'in_progress'. As a consequence, if the whole campaign was marked
   * 'repair_done', bump it back to 'repair_in_progress' (work resumed). The
   * campaign bump is a no-op when it's already in progress/open. Robust: reads
   * the campaign status and only writes when it's 'repair_done'.
   */
  async completeDefect(repairId: string): Promise<void> {
    // Mark a SINGLE defect as finished (locks it on the web). The DB trigger
    // repair_recompute_campaign updates the campaign status accordingly.
    const { error } = await supabase
      .from('repair')
      .update({ status: 'completed', completed_at: new Date().toISOString() })
      .eq('id', repairId);
    if (error) throw new RepairServiceError(error.message, error.code);
  },
  /**
   * Report a SINGLE defect as NOT repaired (red lock on the web). Stored as
   * repair.status = 'not_repaired' (repair.status is free text, no CHECK).
   * Reopening reuses reopenDefect (status back to 'in_progress'). A not-repaired
   * defect is never 'completed', so the DB trigger keeps defect.resolved = false.
   */
  async markDefectNotRepaired(repairId: string): Promise<void> {
    const { error } = await supabase
      .from('repair')
      .update({ status: 'not_repaired' })
      .eq('id', repairId);
    if (error) throw new RepairServiceError(error.message, error.code);
  },
  async reopenDefect(repairId: string, campaignId: string): Promise<void> {
    // 1. Reopen the defect's repair row.
    const { error: repairErr } = await supabase
      .from('repair')
      .update({ status: 'in_progress' })
      .eq('id', repairId);
    if (repairErr) throw new RepairServiceError(repairErr.message, repairErr.code);

    // 2. If the campaign was done, resume it (no-op otherwise).
    const { data: campaignRow, error: readErr } = await supabase
      .from('campaign')
      .select('status')
      .eq('id', campaignId)
      .single();
    if (readErr) throw new RepairServiceError(readErr.message, readErr.code);

    if ((campaignRow as { status?: string } | null)?.status === 'repair_done') {
      await this.updateRepairStatus(campaignId, 'repair_in_progress');
    }
  },
  /**
   * Persist the coating-method text on repair.blade_color with a DIRECT update
   * (same pattern as updateRepairProgress). The value is produced ONCE in the
   * background on the repair screen (RepairWorkflow) via in-browser OCR; the
   * report then reads it from the DB and NEVER runs OCR itself.
   */
  async updateBladeColor(repairId: string, color: string | null): Promise<void> {
    const { error } = await supabase
      .from('repair')
      .update({ blade_color: color })
      .eq('id', repairId);
    if (error) throw new RepairServiceError(error.message, error.code);
  },
  /**
   * List the technicians (profiles with role='technician') available for the
   * "Técnico a cargo" combobox, ordered by name. The visible label is the full
   * name (name + last_name); the value is the profile id.
   */
  async listTechnicians(): Promise<Technician[]> {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, name, last_name')
      .eq('role', 'technician')
      .order('name');
    if (error) throw new RepairServiceError(error.message, error.code);
    return ((data as unknown[]) ?? []).map((row) => {
      const r = row as Record<string, unknown>;
      return {
        id: r.id as string,
        name: fullName({ name: r.name as string | null, last_name: r.last_name as string | null }),
      };
    });
  },
  /**
   * Update the repair campaign workflow status.
   */
  async updateRepairStatus(campaignId: string, status: RepairCampaignStatus): Promise<void> {
    const { error } = await supabase
      .from('campaign')
      .update({ status })
      .eq('id', campaignId);

    if (error) {
      throw new RepairServiceError(error.message, error.code);
    }
  },
};
