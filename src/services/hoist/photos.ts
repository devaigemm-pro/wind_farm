import { supabase } from '@/lib/supabase';
import { HoistCertificationServiceError, PHOTO_BUCKET } from './types';

export const hoistPhotoApi = {
  /**
   * Toggle whether a photo is selected for the hoist-certification report. The
   * RPC is read-only, so selection is persisted by merging
   * metadata.selected_for_report into hoist_cert_photo.metadata (jsonb), reading
   * the current metadata first so other keys are preserved. Mirrors
   * cleaningService.setPhotoSelected.
   */
  async setPhotoSelected(photoId: string, selected: boolean): Promise<void> {
    const { data: current, error: readErr } = await supabase
      .from('hoist_cert_photo')
      .select('metadata')
      .eq('id', photoId)
      .single();
    if (readErr) throw new HoistCertificationServiceError(readErr.message, readErr.code);

    const metadata = {
      ...(((current?.metadata as Record<string, unknown>) ?? {})),
      selected_for_report: selected,
    };

    const { error } = await supabase
      .from('hoist_cert_photo')
      .update({ metadata })
      .eq('id', photoId);
    if (error) throw new HoistCertificationServiceError(error.message, error.code);
  },
  /**
   * Persist the manual order of the photos selected for the report. The array
   * is the desired order (first = first in the report); each photo gets
   * metadata.report_order = its index (metadata is read first and merged so
   * selected_for_report and other keys are preserved). The PDF sorts the
   * selected photos of each item by this value.
   */
  async setReportOrder(orderedPhotoIds: string[]): Promise<void> {
    const ids = [...new Set(orderedPhotoIds.filter(Boolean))];
    if (ids.length === 0) return;
    const { data: rows, error: readErr } = await supabase
      .from('hoist_cert_photo')
      .select('id, metadata')
      .in('id', ids);
    if (readErr) throw new HoistCertificationServiceError(readErr.message, readErr.code);
    const metaById = new Map<string, Record<string, unknown>>(
      ((rows as Array<{ id: string; metadata: unknown }>) ?? []).map((r) => [
        r.id,
        (r.metadata && typeof r.metadata === 'object' ? r.metadata : {}) as Record<string, unknown>,
      ]),
    );
    const results = await Promise.all(
      ids.map((id, index) =>
        supabase
          .from('hoist_cert_photo')
          .update({ metadata: { ...(metaById.get(id) ?? {}), report_order: index } })
          .eq('id', id),
      ),
    );
    const failed = results.find((r: { error: { message: string; code?: string } | null }) => r.error);
    if (failed?.error) {
      throw new HoistCertificationServiceError(failed.error.message, failed.error.code);
    }
  },
  /**
   * Move a photo to a DIFFERENT item (fixing a photo uploaded under the wrong
   * item). Only the row's hoist_item_id + item_code are updated so the tree
   * (built by get_hoist_cert_items, grouped by item) regroups it under the
   * target item. The file is NOT moved in storage: urls resolve purely from
   * storage_path, independent of the item. Mirrors cleaningService.movePhotoToZone.
   * Only meaningful for items that hold photos ('photo' and 'measurement').
   */
  async movePhotoBetweenItems(
    photoId: string,
    targetItemId: string | null,
    targetItemCode: string,
  ): Promise<void> {
    const { error } = await supabase
      .from('hoist_cert_photo')
      .update({ hoist_item_id: targetItemId, item_code: targetItemCode })
      .eq('id', photoId);
    if (error) throw new HoistCertificationServiceError(error.message, error.code);
  },
  /**
   * Upload a photo from the WEB into a hoist-certification item. Mirrors
   * repairService.uploadRepairPhoto / cleaningService.uploadCleaningPhoto:
   *   1. Validate the file is an image (jpeg/png).
   *   2. Upload to the PUBLIC 'inspection-photos' bucket under
   *      `hoist/{campaign_id}/{item_code}/...` (same prefix the mobile app uses).
   *   3. Insert a hoist_cert_photo row (campaign_id, hoist_item_id, item_code,
   *      storage_path, filename, capture_order, metadata {}).
   * The uploader is recorded like repair: storage.objects.owner_id. No extra column.
   *
   * capture_order = max existing within the item (campaign + item_code) + 1, else 1.
   */
  async uploadHoistPhoto(
    file: File,
    payload: { campaignId: string; itemId: string | null; itemCode: string },
  ): Promise<void> {
    if (file.type !== 'image/jpeg' && file.type !== 'image/png') {
      throw new HoistCertificationServiceError(
        `Unsupported file type: ${file.type || 'unknown'}. Only JPEG and PNG are allowed.`,
      );
    }

    const safeName = file.name.replace(/[^\w.-]+/g, '_');
    const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const storagePath = `hoist/${payload.campaignId}/${payload.itemCode}/${unique}_${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(storagePath, file, { contentType: file.type, upsert: false });
    if (uploadError) {
      throw new HoistCertificationServiceError(`Storage upload failed: ${uploadError.message}`);
    }

    let captureOrder = 1;
    const { data: orderRows } = await supabase
      .from('hoist_cert_photo')
      .select('capture_order')
      .eq('campaign_id', payload.campaignId)
      .eq('item_code', payload.itemCode)
      .order('capture_order', { ascending: false })
      .limit(1);
    const top = (orderRows as Array<{ capture_order: number | null }> | null)?.[0];
    if (top?.capture_order != null) captureOrder = Number(top.capture_order) + 1;

    // If the DB insert fails, remove the uploaded file so no orphan object stays.
    const { error: insertError } = await supabase.from('hoist_cert_photo').insert({
      campaign_id: payload.campaignId,
      hoist_item_id: payload.itemId,
      item_code: payload.itemCode,
      storage_path: storagePath,
      filename: file.name,
      capture_order: captureOrder,
      metadata: {},
    });
    if (insertError) {
      await supabase.storage.from(PHOTO_BUCKET).remove([storagePath]);
      throw new HoistCertificationServiceError(
        `DB insert failed: ${insertError.message}`,
        insertError.code,
      );
    }
  },
};
