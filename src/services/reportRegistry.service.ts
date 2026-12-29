import { supabase } from '@/lib/supabase';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

/**
 * Report types stored in `report.type` (CHECK report_type_check, see
 * supabase/migrations/20261229000001_report_types_all.sql).
 *
 * reference_id per type:
 *   inspection            → inspection.id
 *   consolidated          → wind_farm.id (edge function generate-consolidated-report)
 *   repair                → repair.id
 *   cleaning              → campaign.id (type 'cleaning')
 *   hoist_certification   → campaign.id (turbine campaign or 'hoist_certification_group')
 *   hoist_not_certified   → same as hoist_certification (Anexo II)
 *   campaign_progress     → wind_farm.id
 *   repair_history        → wind_farm.id
 *   repair_category_xlsx  → campaign.id (type 'repair')
 */
export type RegisteredReportType =
  | 'inspection'
  | 'consolidated'
  | 'repair'
  | 'cleaning'
  | 'hoist_certification'
  | 'hoist_not_certified'
  | 'campaign_progress'
  | 'repair_history'
  | 'repair_category_xlsx';

export interface RegisterReportInput {
  type: RegisteredReportType;
  referenceId: string;
  blob: Blob;
  filename: string;
  /**
   * What gets replaced before inserting:
   *   'reference' (default) → every previous report of the same reference_id + type
   *     (same rule as the repair report: only the latest one remains).
   *   'filename' → only a previous report with the same reference_id + type +
   *     filename (dated snapshots such as the campaign progress PDF keep history).
   */
  replace?: 'reference' | 'filename';
}

const safeName = (s: string) => s.replace(/[^\w.-]+/g, '_');

/**
 * Upload a generated report to the private `reports` bucket and insert its row
 * in `report`, replacing the previous one (storage + row). Best-effort: it never
 * throws, so the on-the-fly download is never affected; failures are logged.
 * Returns the storage path, or null when it could not be persisted.
 */
export async function registerReport(input: RegisterReportInput): Promise<string | null> {
  const { type, referenceId, blob, replace = 'reference' } = input;
  if (!referenceId) return null;
  const filename = safeName(input.filename);
  try {
    // The INSERT policy checks generated_by = auth.uid().
    const { data: authData } = await supabase.auth.getUser();
    const generatedBy = authData?.user?.id ?? null;
    if (!generatedBy) {
      console.error('[reportRegistry] no session, report not registered:', type, referenceId);
      return null;
    }

    // 1. Remove the previous report(s) (storage + rows).
    try {
      let prevQuery = db
        .from('report')
        .select('id, storage_path')
        .eq('reference_id', referenceId)
        .eq('type', type);
      if (replace === 'filename') prevQuery = prevQuery.eq('filename', filename);
      const { data: prev } = await prevQuery;
      const prevRows = (prev as { id: string; storage_path: string | null }[]) || [];
      const paths = prevRows
        .map((r) => r.storage_path)
        .filter((p): p is string => !!p && !p.startsWith('pending/'));
      if (paths.length > 0) await supabase.storage.from('reports').remove(paths);
      if (prevRows.length > 0) {
        await db.from('report').delete().in('id', prevRows.map((r) => r.id));
      }
    } catch (cleanupErr) {
      console.error('[reportRegistry] cleanup failed:', cleanupErr);
    }

    // 2. Upload the file. Timestamp in the path so a regenerated report never
    //    collides with a cached signed URL of the previous one.
    const storagePath = `${type}/${referenceId}/${Date.now()}_${filename}`;
    const { error: uploadError } = await supabase.storage
      .from('reports')
      .upload(storagePath, blob, {
        contentType: blob.type || 'application/octet-stream',
        upsert: true,
      });
    if (uploadError) {
      // No row without a real file: it would show a dead download in /reports.
      console.error('[reportRegistry] upload failed:', type, referenceId, uploadError);
      return null;
    }

    // 3. Insert the row.
    const { error: insertError } = await db.from('report').insert({
      reference_id: referenceId,
      type,
      generated_by: generatedBy,
      generated_at: new Date().toISOString(),
      filename,
      storage_path: storagePath,
    });
    if (insertError) {
      console.error('[reportRegistry] insert failed:', type, referenceId, insertError);
      // Don't leave an orphan file behind.
      await supabase.storage.from('reports').remove([storagePath]);
      return null;
    }
    return storagePath;
  } catch (err) {
    console.error('[reportRegistry] unexpected error:', type, referenceId, err);
    return null;
  }
}

/** Fire-and-forget wrapper: start the registration without awaiting it. */
export function registerReportInBackground(input: RegisterReportInput): void {
  void registerReport(input);
}
