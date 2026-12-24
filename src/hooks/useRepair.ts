import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { repairService } from '@/services/repair.service';
import type {
  RepairCampaignDetail,
  RepairTree,
  RepairSummary,
  Technician,
} from '@/services/repair.service';
import type { RepairCampaignStatus } from '@/types';

// ─── Repair campaign header ──────────────────────────────────────────────────

export function useRepairCampaignDetail(campaignId: string | undefined) {
  return useQuery<RepairCampaignDetail>({
    queryKey: ['repair-campaign-detail', campaignId],
    queryFn: () => repairService.getRepairCampaign(campaignId!),
    enabled: !!campaignId,
  });
}

// ─── Repair tree (defects → 11 stages → photos) ──────────────────────────────

export function useRepairTree(campaignId: string | undefined) {
  return useQuery<RepairTree>({
    queryKey: ['repair-tree', campaignId],
    queryFn: () => repairService.getRepairTree(campaignId!),
    enabled: !!campaignId,
    // Photos resolve to PUBLIC URLs (no expiry), so a short stale window is fine.
    staleTime: 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
}

// ─── Repair summary (campaigns panel row) ────────────────────────────────────

export function useRepairSummary(campaignId: string | undefined) {
  return useQuery<RepairSummary>({
    queryKey: ['repair-summary', campaignId],
    queryFn: () => repairService.getRepairSummary(campaignId!),
    enabled: !!campaignId,
  });
}

// ─── Optimistic helpers for per-defect edits ─────────────────────────────────
// getRepairTree is a heavy pipeline (work orders → repairs → defects → stages →
// photos). Waiting for it after every small edit made the screen feel slow, so
// small edits patch the cached tree immediately (same pattern as
// useSetPhotoSelected), roll back on error, and only mark the tree stale.
type TreeNode = RepairTree[number];
async function patchTree(
  queryClient: ReturnType<typeof useQueryClient>,
  campaignId: string | undefined,
  match: (node: TreeNode) => boolean,
  patch: (node: TreeNode) => TreeNode,
): Promise<{ prev: RepairTree | undefined }> {
  const treeKey = ['repair-tree', campaignId];
  await queryClient.cancelQueries({ queryKey: treeKey });
  const prev = queryClient.getQueryData<RepairTree>(treeKey);
  if (prev) {
    queryClient.setQueryData<RepairTree>(
      treeKey,
      prev.map((node) => (match(node) ? patch(node) : node)),
    );
  }
  return { prev };
}
function rollbackTree(
  queryClient: ReturnType<typeof useQueryClient>,
  campaignId: string | undefined,
  context: { prev: RepairTree | undefined } | undefined,
) {
  if (context?.prev) queryClient.setQueryData(['repair-tree', campaignId], context.prev);
}
function markTreeStale(queryClient: ReturnType<typeof useQueryClient>, campaignId: string | undefined) {
  queryClient.invalidateQueries({ queryKey: ['repair-tree', campaignId], refetchType: 'none' });
}

// ─── Mutations ────────────────────────────────────────────────────────────────

/**
 * Toggle a photo's selection for the report (persisted in
 * repair_photo.metadata.selected_for_report), then refresh tree + summary
 * via react-query invalidation (no page reload).
 */
export function useSetPhotoSelected(campaignId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ photoId, selected }: { photoId: string; selected: boolean }) =>
      repairService.setPhotoSelected(photoId, selected),
    // Optimistically flip the photo between columns so it moves instantly,
    // without waiting for the heavy getRepairTree pipeline to refetch.
    onMutate: async ({ photoId, selected }) => {
      const treeKey = ['repair-tree', campaignId];
      await queryClient.cancelQueries({ queryKey: treeKey });
      const prev = queryClient.getQueryData<RepairTree>(treeKey);
      if (prev) {
        const next: RepairTree = prev.map((node) => ({
          ...node,
          stages: node.stages.map((stage) => ({
            ...stage,
            photos: stage.photos.map((photo) =>
              photo.id === photoId ? { ...photo, repairSelected: selected } : photo,
            ),
          })),
        }));
        queryClient.setQueryData(treeKey, next);
      }
      return { prev };
    },
    onError: (_err, _vars, context) => {
      if (context?.prev) {
        queryClient.setQueryData(['repair-tree', campaignId], context.prev);
      }
    },
    onSettled: () => {
      // The DB write already happened and the optimistic update left the photo
      // in the correct column. Refresh the summary (selected counter), but only
      // mark the tree stale (no immediate refetch) to avoid a reorder/flicker.
      queryClient.invalidateQueries({ queryKey: ['repair-summary', campaignId] });
      queryClient.invalidateQueries({
        queryKey: ['repair-tree', campaignId],
        refetchType: 'none',
      });
    },
  });
}

/**
 * Persist the manual order of the photos selected for the report (drag to
 * reorder inside the "selected for report" column). Optimistically rewrites
 * photo.reportOrder in the cached tree so the cards swap instantly, with
 * rollback on error. Same pattern as useSetPhotoSelected: the tree is only
 * marked stale (no immediate refetch) to avoid a reorder flicker.
 */
export function useReorderReportPhotos(campaignId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orderedIds }: { orderedIds: string[] }) =>
      repairService.setReportOrder(orderedIds),
    onMutate: async ({ orderedIds }) => {
      const treeKey = ['repair-tree', campaignId];
      await queryClient.cancelQueries({ queryKey: treeKey });
      const prev = queryClient.getQueryData<RepairTree>(treeKey);
      if (prev) {
        const indexById = new Map(orderedIds.map((id, i) => [id, i]));
        const next: RepairTree = prev.map((node) => ({
          ...node,
          stages: node.stages.map((stage) => ({
            ...stage,
            photos: stage.photos.map((photo) =>
              indexById.has(photo.id)
                ? { ...photo, reportOrder: indexById.get(photo.id)! }
                : photo,
            ),
          })),
        }));
        queryClient.setQueryData(treeKey, next);
      }
      return { prev };
    },
    onError: (_err, _vars, context) => {
      if (context?.prev) {
        queryClient.setQueryData(['repair-tree', campaignId], context.prev);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: ['repair-tree', campaignId],
        refetchType: 'none',
      });
    },
  });
}

/**
 * Move a photo to a DIFFERENT stage of the same defect (fixing a photo uploaded
 * under the wrong stage). Optimistically moves the photo from its origin stage's
 * photos[] to the target stage's photos[] in the cached tree so it jumps columns
 * instantly, with rollback on error. Mirrors useSetPhotoSelected: summary
 * refetch + tree marked stale (no immediate refetch) to avoid a reorder flicker.
 */
export function useMovePhotoToStage(campaignId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      photoId,
      targetStageId,
      targetStageCode,
    }: {
      photoId: string;
      targetStageId: string;
      targetStageCode: string;
    }) => repairService.movePhotoToStage(photoId, targetStageId, targetStageCode),
    onMutate: async ({ photoId, targetStageId, targetStageCode }) => {
      const treeKey = ['repair-tree', campaignId];
      await queryClient.cancelQueries({ queryKey: treeKey });
      const prev = queryClient.getQueryData<RepairTree>(treeKey);
      if (prev) {
        const next: RepairTree = prev.map((node) => {
          // Find the moving photo inside THIS node's stages (if present).
          let moving: RepairTree[number]['stages'][number]['photos'][number] | undefined;
          for (const stage of node.stages) {
            const found = stage.photos.find((p) => p.id === photoId);
            if (found) {
              moving = found;
              break;
            }
          }
          if (!moving) return node;
          const movedPhoto = {
            ...moving,
            repairStageId: targetStageId,
            stageCode: targetStageCode,
          };
          return {
            ...node,
            stages: node.stages.map((stage) => {
              // Remove from the origin stage.
              if (stage.photos.some((p) => p.id === photoId)) {
                return { ...stage, photos: stage.photos.filter((p) => p.id !== photoId) };
              }
              // Add to the target stage (append, then keep captureOrder order).
              if (stage.stageId === targetStageId) {
                const photos = [...stage.photos, movedPhoto].sort(
                  (a, b) => a.captureOrder - b.captureOrder,
                );
                return { ...stage, photos };
              }
              return stage;
            }),
          };
        });
        queryClient.setQueryData(treeKey, next);
      }
      return { prev };
    },
    onError: (_err, _vars, context) => {
      if (context?.prev) {
        queryClient.setQueryData(['repair-tree', campaignId], context.prev);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['repair-summary', campaignId] });
      queryClient.invalidateQueries({
        queryKey: ['repair-tree', campaignId],
        refetchType: 'none',
      });
    },
  });
}

/**
 * Upload a photo (from the web) into a specific repair stage: upload to the
 * public 'inspection-photos' bucket + insert a repair_photo row, then refresh
 * tree + summary via react-query invalidation (same pattern as
 * useDeleteRepairDefect). Unlike selection/move, this is a full refetch because
 * a brand-new photo row needs the server pipeline (URL resolution, uploader
 * name) to render correctly.
 */
export function useUploadRepairPhoto(campaignId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      file,
      repairId,
      repairStageId,
      stageCode,
    }: {
      file: File;
      repairId: string;
      repairStageId: string;
      stageCode: string;
    }) =>
      repairService.uploadRepairPhoto(file, {
        repairId,
        repairStageId,
        stageCode,
        campaignId: campaignId!,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['repair-tree', campaignId] });
      queryClient.invalidateQueries({ queryKey: ['repair-summary', campaignId] });
    },
  });
}

/**
 * Permanently delete a defect from the repair campaign (whole chain:
 * repair_photo → repair_stage → repair → work_order → quote_item → defect),
 * then refresh tree + summary via react-query invalidation.
 */
export function useDeleteRepairDefect(campaignId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      workOrderId,
      repairId,
      defectId,
    }: {
      workOrderId: string | null;
      repairId: string | null;
      defectId: string | null;
    }) => repairService.deleteRepairDefect({ workOrderId, repairId, defectId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['repair-tree', campaignId] });
      queryClient.invalidateQueries({ queryKey: ['repair-summary', campaignId] });
    },
  });
}

/**
 * Update a defect's editable fields (type, defect_number, defect_identifier)
 * with a DIRECT write — no recompute of the numbering, so a manually edited
 * defect_number stays fixed. Refreshes the tree so the list shows the new
 * values.
 */
export function useUpdateDefectFields(campaignId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      defectId,
      type,
      defectNumber,
      defectIdentifier,
      severity,
    }: {
      defectId: string;
      type?: string;
      defectNumber?: string | null;
      defectIdentifier?: string | null;
      severity?: number | null;
    }) =>
      repairService.updateDefectFields(defectId, {
        type,
        defectNumber,
        defectIdentifier,
        severity,
      }),
    onMutate: (vars) =>
      patchTree(
        queryClient,
        campaignId,
        (node) => node.defect.id === vars.defectId,
        (node) => ({
          ...node,
          defect: {
            ...node.defect,
            ...(vars.type !== undefined ? { type: vars.type } : null),
            ...(vars.defectNumber !== undefined ? { defectNumber: vars.defectNumber } : null),
            ...(vars.defectIdentifier !== undefined
              ? { defectIdentifier: vars.defectIdentifier }
              : null),
            ...(vars.severity !== undefined ? { severity: vars.severity ?? 0 } : null),
          },
        }),
      ),
    onError: (_err, _vars, context) => rollbackTree(queryClient, campaignId, context),
    onSettled: () => markTreeStale(queryClient, campaignId),
  });
}

/**
 * Update a repair's progress fields (start/final category, assigned technician,
 * progress %) with a DIRECT write on the `repair` row. Refreshes the tree so the
 * controls reflect the saved values. Same pattern as useUpdateDefectFields.
 */
export function useUpdateRepairProgress(campaignId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      repairId,
      startCategory,
      finalCategory,
      assignedTechnicianId,
      progressPercent,
    }: {
      repairId: string;
      startCategory?: number | null;
      finalCategory?: number | null;
      assignedTechnicianId?: string | null;
      progressPercent?: number | null;
    }) =>
      repairService.updateRepairProgress(repairId, {
        startCategory,
        finalCategory,
        assignedTechnicianId,
        progressPercent,
      }),
    onMutate: (vars) =>
      patchTree(
        queryClient,
        campaignId,
        (node) => node.repairId === vars.repairId,
        (node) => ({
          ...node,
          ...(vars.startCategory !== undefined ? { startCategory: vars.startCategory } : null),
          ...(vars.finalCategory !== undefined ? { finalCategory: vars.finalCategory } : null),
          ...(vars.assignedTechnicianId !== undefined
            ? { assignedTechnicianId: vars.assignedTechnicianId }
            : null),
          ...(vars.progressPercent !== undefined ? { progressPercent: vars.progressPercent } : null),
        }),
      ),
    onError: (_err, _vars, context) => rollbackTree(queryClient, campaignId, context),
    onSettled: () => markTreeStale(queryClient, campaignId),
  });
}

/**
 * Persist the coating-method text on repair.blade_color (DIRECT write), then
 * refresh the tree so the report reads the cached value. Fired ONCE per repair
 * from the background OCR on the repair screen; same invalidation pattern as
 * useUpdateRepairProgress.
 */
export function useUpdateBladeColor(campaignId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ repairId, color }: { repairId: string; color: string | null }) =>
      repairService.updateBladeColor(repairId, color),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['repair-tree', campaignId] });
    },
  });
}

/** List technicians (profiles with role='technician') for the assignment combobox. */
export function useTechnicians() {
  return useQuery<Technician[]>({
    queryKey: ['technicians'],
    queryFn: () => repairService.listTechnicians(),
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  });
}

/**
 * Reopen a single finished defect (set its repair row back to 'in_progress')
 * and, as a consequence, resume the campaign if it was 'repair_done'. Refreshes
 * the tree + summary (so the defect badge flips) and the campaigns list (so the
 * panel status badge updates without a reload).
 */
export function useCompleteDefect(campaignId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (repairId: string) => repairService.completeDefect(repairId),
    // The lock flips instantly; the campaign status/summary refresh in background.
    onMutate: (repairId: string) =>
      patchTree(
        queryClient,
        campaignId,
        (node) => node.repairId === repairId,
        (node) => ({ ...node, repairStatus: 'completed' }),
      ),
    onError: (_err, _vars, context) => rollbackTree(queryClient, campaignId, context),
    onSettled: () => {
      markTreeStale(queryClient, campaignId);
      queryClient.invalidateQueries({ queryKey: ['repair-summary', campaignId] });
      queryClient.invalidateQueries({ queryKey: ['campaigns'] });
    },
  });
}
/** Report a single defect as NOT repaired (red lock). Same optimistic flow as useCompleteDefect. */
export function useMarkDefectNotRepaired(campaignId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (repairId: string) => repairService.markDefectNotRepaired(repairId),
    onMutate: (repairId: string) =>
      patchTree(
        queryClient,
        campaignId,
        (node) => node.repairId === repairId,
        (node) => ({ ...node, repairStatus: 'not_repaired' }),
      ),
    onError: (_err, _vars, context) => rollbackTree(queryClient, campaignId, context),
    onSettled: () => {
      markTreeStale(queryClient, campaignId);
      queryClient.invalidateQueries({ queryKey: ['repair-summary', campaignId] });
      queryClient.invalidateQueries({ queryKey: ['campaigns'] });
    },
  });
}
export function useReopenDefect(campaignId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (repairId: string) => repairService.reopenDefect(repairId, campaignId!),
    // The lock flips instantly; the campaign status/summary refresh in background.
    onMutate: (repairId: string) =>
      patchTree(
        queryClient,
        campaignId,
        (node) => node.repairId === repairId,
        (node) => ({ ...node, repairStatus: 'in_progress' }),
      ),
    onError: (_err, _vars, context) => rollbackTree(queryClient, campaignId, context),
    onSettled: () => {
      markTreeStale(queryClient, campaignId);
      queryClient.invalidateQueries({ queryKey: ['repair-summary', campaignId] });
      queryClient.invalidateQueries({ queryKey: ['campaigns'] });
    },
  });
}

/** Update repair campaign status, then refresh detail + summary. */
export function useUpdateRepairStatus(campaignId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (status: RepairCampaignStatus) =>
      repairService.updateRepairStatus(campaignId!, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['repair-campaign-detail', campaignId] });
      queryClient.invalidateQueries({ queryKey: ['repair-summary', campaignId] });
      queryClient.invalidateQueries({ queryKey: ['campaigns'] });
    },
  });
}
