import { supabase } from '@/lib/supabase';
import { getStageCatalogLabel } from '@/constants/repair-stages';
import { fullName } from '@/utils/fullName';
import { documentManagerSignatureService } from '@/services/document-manager-signature.service';
import { type DefectForPdf, type RepairPdfContext, type RepairPhotoForPdf } from './types';
import { NA } from './shared';

// Imported photos live under `inspection-imports/...` in the PRIVATE
// 'asset-documents' bucket and need a SIGNED url; native repair photos live
// under repairs/... in the PUBLIC 'inspection-photos' bucket (public url).
// Same bucket split as repair.service.ts / drone-upload.service.ts.
export const PDF_IMPORT_PATH_PREFIX = 'inspection-imports/';

export const PDF_IMPORT_BUCKET = 'asset-documents';

export function isImportedPhotoPath(storagePath: string): boolean {
  return !!storagePath && storagePath.startsWith(PDF_IMPORT_PATH_PREFIX);
}

export function resolvePhotoUrl(storagePath: string): string {
  // Imported photos can't be resolved synchronously (private bucket, signed
  // url). Return '' here; they're patched in batch after the fetch loop. Native
  // repair photos resolve to a public URL from 'inspection-photos'.
  if (isImportedPhotoPath(storagePath)) return '';
  const { data } = supabase.storage.from('inspection-photos').getPublicUrl(storagePath);
  return data?.publicUrl ?? '';
}

/**
 * Batch-resolve SIGNED urls for imported photo paths (private 'asset-documents'
 * bucket), keyed by storage path. One call for all paths.
 */
export async function resolveImportedPhotoSignedUrls(
  paths: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = [...new Set(paths.filter(isImportedPhotoPath))];
  if (unique.length === 0) return map;

  const { data } = await supabase.storage
    .from(PDF_IMPORT_BUCKET)
    .createSignedUrls(unique, 3600);

  for (const item of data ?? []) {
    if (item.signedUrl && !item.error && item.path) {
      map.set(item.path, item.signedUrl);
    }
  }
  return map;
}

// ─── Data Fetching ────────────────────────────────────────────────────────────

/** Reads a possibly-JSON metadata value and returns whether selected_for_report is true. */
export function isSelectedForReport(metadata: unknown): boolean {
  let obj: unknown = metadata;
  if (typeof obj === 'string') {
    try {
      obj = JSON.parse(obj);
    } catch {
      return false;
    }
  }
  if (!!obj && typeof obj === 'object') {
    return Boolean((obj as Record<string, unknown>).selected_for_report);
  }
  return false;
}

/** Reads metadata.report_order (manual order of the photos selected for the report). */
export function reportOrderFromMetadata(metadata: unknown): number | null {
  let obj: unknown = metadata;
  if (typeof obj === 'string') {
    try {
      obj = JSON.parse(obj);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object') return null;
  const v = (obj as Record<string, unknown>).report_order;
  const n = typeof v === 'number' ? v : Number(v);
  return v != null && Number.isFinite(n) ? n : null;
}

/** Manual drag order first (report_order), then the rest by captureOrder — the
 *  same rule the repair screen uses for the "selected for report" column. */
export function byReportOrder(a: RepairPhotoForPdf, b: RepairPhotoForPdf): number {
  const ao = a.reportOrder;
  const bo = b.reportOrder;
  if (ao != null && bo != null && ao !== bo) return ao - bo;
  if (ao != null && bo == null) return -1;
  if (ao == null && bo != null) return 1;
  return a.captureOrder - b.captureOrder;
}

/** Safe number parse → null when absent. */
export function numOrNull(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  return isNaN(n) ? null : n;
}

export async function fetchRepairData(campaignId: string): Promise<RepairPdfContext> {
  // 1. Campaign + turbine + wind farm
  const { data: campaign, error: campErr } = await supabase
    .from('campaign')
    .select(`
      id, name, status, created_at, quote_id, turbine_id,
      wind_farm:wind_farm_id ( name, location, manager_name, manager_role, country, client ),
      turbine:turbine_id ( id, name, model, manufacturer )
    `)
    .eq('id', campaignId)
    .single();

  if (campErr || !campaign) throw campErr || new Error('Repair campaign not found');

  const wf = (campaign.wind_farm as Record<string, unknown>) ?? {};
  const turbine = (campaign.turbine as Record<string, unknown>) ?? {};
  const turbineId = (turbine.id as string) ?? campaign.turbine_id ?? null;

  // 2. Blades of the turbine
  const bladesP = (async () => {
  let blades: RepairPdfContext['blades'] = [];
  if (turbineId) {
    const { data: bladeRows } = await supabase
      .from('blade')
      .select('position, serial_number, length_meters')
      .eq('turbine_id', turbineId)
      .order('position');
    blades = ((bladeRows as unknown[]) ?? []).map((b) => {
      const r = b as Record<string, unknown>;
      return {
        position: Number(r.position),
        serialNumber: (r.serial_number as string) ?? null,
        lengthMeters: r.length_meters != null ? Number(r.length_meters) : null,
      };
    });
  }
  return blades;
  })();

  // 3. Technician info — prefer the quote's quoted_by, fallback to campaign creator.
  const technicianP = (async () => {
  let technicianName = NA;
  let technicianEmail = '';
  let quotedById: string | null = null;
  if (campaign.quote_id) {
    const { data: quote } = await supabase
      .from('quote')
      .select('quoted_by')
      .eq('id', campaign.quote_id)
      .single();
    quotedById = (quote?.quoted_by as string) ?? null;
  }
  if (quotedById) {
    const { data: prof } = await supabase
      .from('profiles')
      .select('name, last_name, email')
      .eq('id', quotedById)
      .single();
    if (prof) {
      technicianName = fullName({ name: prof.name as string, last_name: prof.last_name as string | null }) || NA;
      technicianEmail = (prof.email as string) || '';
    }
  }
  return { technicianName, technicianEmail };
  })();

  // 4. Repair photos — from the OFFICIAL view `repair_photos_detailed` (one row per
  //    photo, with all context). We filter by the campaign's quote_id and order by
  //    stage_order then capture_order. We NEVER read inspection_photo for repair
  //    evidence. Every value below comes from the view (BD) — nothing invented.
  let photos: RepairPhotoForPdf[] = [];
  let repairStartedAt: string | null = null;
  let repairCompletedAt: string | null = null;
  const defectIdsFromView = new Set<string>();

  if (campaign.quote_id) {
    const { data: viewRows, error: viewErr } = await supabase
      .from('repair_photos_detailed')
      .select('photo_id,storage_path,thumbnail_path,filename,capture_order,captured_at,uploaded_at,metadata,repair_stage_id,stage_code,stage_label,stage_order,stage_note,stage_status,repair_id,repair_status,repair_started_at,repair_completed_at,technician_id,technician_name,technician_email,work_order_id,quote_id,blade_side,defect_id,defect_type,defect_description,defect_severity,turbine_id,turbine_name,wind_farm_id,wind_farm_name')
      .eq('quote_id', campaign.quote_id)
      .order('stage_order')
      .order('capture_order');
    if (viewErr) throw viewErr;

    for (const rr of (viewRows as unknown[]) ?? []) {
      const r = rr as Record<string, unknown>;
      const photoId = (r.photo_id as string) ?? (r.id as string) ?? '';
      if (!photoId) continue;

      const storagePath = (r.storage_path as string) ?? '';
      const defectId = (r.defect_id as string) ?? null;
      const repairId = (r.repair_id as string) ?? null;
      if (defectId) defectIdsFromView.add(defectId);

      // Track repair timeframe from the BD (any row carries it).
      if (!repairStartedAt && r.repair_started_at) {
        repairStartedAt = r.repair_started_at as string;
      }
      if (!repairCompletedAt && r.repair_completed_at) {
        repairCompletedAt = r.repair_completed_at as string;
      }

      const stageCode = (r.stage_code as string) ?? '';
      const stageLabel =
        (r.stage_label as string) ||
        (stageCode ? getStageCatalogLabel(stageCode, 'es') : '');

      photos.push({
        photoId,
        defectId,
        repairId,
        stageCode,
        stageLabel,
        stageOrder: Number(r.stage_order) || 0,
        captureOrder: Number(r.capture_order) || 0,
        capturedAt: (r.captured_at as string) ?? null,
        repairCompletedAt: (r.repair_completed_at as string) ?? null,
        bladeSide: (r.blade_side as string) ?? null,
        turbineName: (r.turbine_name as string) ?? null,
        storagePath,
        url: resolvePhotoUrl(storagePath),
        selected: isSelectedForReport(r.metadata),
        reportOrder: reportOrderFromMetadata(r.metadata),
      });
    }

    // Imported photos (private 'asset-documents' bucket) need SIGNED urls, which
    // can't be resolved synchronously inside the loop above. Resolve them all in
    // ONE batched call and patch the photos; native photos keep their public URL.
    const importedSignedByPath = await resolveImportedPhotoSignedUrls(
      photos.map((p) => p.storagePath),
    );
    for (const p of photos) {
      if (isImportedPhotoPath(p.storagePath)) {
        p.url = importedSignedByPath.get(p.storagePath) ?? '';
      }
    }
  }

  // 4b. Filter to selected_for_report=true. If NONE selected, fall back to all.
  const anySelected = photos.some((p) => p.selected);
  if (anySelected) {
    photos = photos.filter((p) => p.selected);
  }

  // 5. Defect dimensions/sides — read the `defect` table by the defect_id set from
  //    the view. This populates Largo/Ancho/lados. Blade position + serial are
  //    resolved via defect → inspection → blade.
  const defects: DefectForPdf[] = [];
  if (defectIdsFromView.size > 0) {
    const defectIds = [...defectIdsFromView];
    const { data: defectRows, error: defErr } = await supabase
      .from('defect')
      .select('id, type, severity, distance_from_root, width_cm, height_cm, side, description, defect_number, defect_identifier, inspection_id')
      .in('id', defectIds);
    if (defErr) throw defErr;

    // Resolve blade (position + serial) per defect via inspection → blade.
    const inspectionIds = [
      ...new Set(
        ((defectRows as unknown[]) ?? [])
          .map((d) => (d as Record<string, unknown>).inspection_id as string)
          .filter(Boolean),
      ),
    ];
    const bladeByInspection: Record<string, { position: number; serial: string | null }> = {};
    if (inspectionIds.length > 0) {
      const { data: inspRows } = await supabase
        .from('inspection')
        .select('id, blade:blade_id ( position, serial_number )')
        .in('id', inspectionIds);
      for (const ir of (inspRows as unknown[]) ?? []) {
        const r = ir as Record<string, unknown>;
        const blade = (r.blade as Record<string, unknown>) ?? {};
        bladeByInspection[r.id as string] = {
          position: Number(blade.position) || 0,
          serial: (blade.serial_number as string) ?? null,
        };
      }
    }

    for (const dr of (defectRows as unknown[]) ?? []) {
      const r = dr as Record<string, unknown>;
      const inspId = (r.inspection_id as string) ?? '';
      const bladeInfo = bladeByInspection[inspId] ?? { position: 0, serial: null };
      defects.push({
        id: (r.id as string) ?? '',
        type: (r.type as string) ?? 'other',
        severity: numOrNull(r.severity),
        distanceFromRoot: numOrNull(r.distance_from_root),
        widthCm: numOrNull(r.width_cm),
        heightCm: numOrNull(r.height_cm),
        side: (r.side as string) ?? null,
        description: (r.description as string) ?? null,
        defectNumber: (r.defect_number as string) ?? null,
        defectIdentifier: (r.defect_identifier as string) ?? null,
        bladePosition: bladeInfo.position,
        bladeSerial: bladeInfo.serial,
      });
    }
  }

  // 5b. Z1/Z2 of the `analisis_falla` stage per repair — the damage location is
  //     (z1 + z2) / 2 (doc §4). z1/z2 live ONLY on the analisis_falla row of
  //     repair_stage; they may be null when the technician hasn't entered them.
  const failureZByRepair: Record<string, { z1: number | null; z2: number | null }> = {};
  // Optional groups the technician did NOT enable (optional=true AND
  // enabled=false), keyed by repair_id → Set<stage_code>. Their photos must be
  // excluded from the report. Sourced from repair_stage in the SAME query as Z.
  const disabledStagesByRepair: Record<string, Set<string>> = {};
  const repairIdsForZ = [
    ...new Set(photos.map((p) => p.repairId).filter((id): id is string => Boolean(id))),
  ];
  if (repairIdsForZ.length > 0) {
    // One query to repair_stage per scope: Z1/Z2 (analisis_falla) AND the
    // optional/enabled flags for every stage, so we can drop disabled groups.
    const { data: stageRows } = await supabase
      .from('repair_stage')
      .select('repair_id, stage_code, optional, enabled, z1, z2')
      .in('repair_id', repairIdsForZ);
    for (const sr of (stageRows as unknown[]) ?? []) {
      const r = sr as Record<string, unknown>;
      const repairId = r.repair_id as string;
      if (!repairId) continue;
      const stageCode = (r.stage_code as string) ?? '';

      if (stageCode === 'analisis_falla' && !(repairId in failureZByRepair)) {
        failureZByRepair[repairId] = { z1: numOrNull(r.z1), z2: numOrNull(r.z2) };
      }

      // Hide rule: optional group that the technician did NOT enable.
      const optional = r.optional === true;
      const enabled = r.enabled == null ? true : r.enabled === true;
      if (optional && !enabled && stageCode) {
        (disabledStagesByRepair[repairId] ??= new Set<string>()).add(stageCode);
      }
    }
  }

  // Drop photos belonging to a disabled optional group (by repair_id + stage_code)
  // so the report reflects only the work actually executed (doc §3).
  photos = photos.filter((p) => {
    if (!p.repairId) return true;
    const disabled = disabledStagesByRepair[p.repairId];
    return !disabled || !disabled.has(p.stageCode);
  });

  // 6. Total man-hours (HH) — Σ(quote_item.labor_hours × coalesce(technicians,1))
  //    over the quote's items. null when there's no quote or no items.
  const totalHHP = (async () => {
  let totalHH: number | null = null;
  if (campaign.quote_id) {
    const { data: quoteItems } = await supabase
      .from('quote_item')
      .select('labor_hours, technicians')
      .eq('quote_id', campaign.quote_id);
    const items = (quoteItems as unknown[]) ?? [];
    if (items.length > 0) {
      totalHH = items.reduce((sum: number, it) => {
        const r = it as Record<string, unknown>;
        const hours = numOrNull(r.labor_hours) ?? 0;
        const techs = numOrNull(r.technicians) ?? 1;
        return sum + hours * techs;
      }, 0);
    }
  }
  return totalHH;
  })();

  // 7. "Informe realizado por" — the CURRENT authenticated user who generates the
  //    PDF (auth.uid → profiles), NOT the quote's quoted_by.
  const reportedByP = (async () => {
  let reportedBy = NA;
  try {
    const { data: authData } = await supabase.auth.getUser();
    const authUid = authData?.user?.id ?? null;
    if (authUid) {
      const { data: prof } = await supabase
        .from('profiles')
        .select('name, last_name')
        .eq('id', authUid)
        .single();
      if (prof) {
        reportedBy =
          fullName({ name: prof.name as string, last_name: prof.last_name as string | null }) || NA;
      }
    }
  } catch {
    reportedBy = NA;
  }
  return reportedBy;
  })();

  // 8. "Técnico(s) a cargo" — distinct technicians who performed the repairs,
  //    from the `repair` table filtered by the defect_id set we already have.
  let techniciansInCharge = '';
  if (defects.length > 0) {
    const defectIds = defects.map((d) => d.id).filter(Boolean);
    if (defectIds.length > 0) {
      const { data: repairRows } = await supabase
        .from('repair')
        .select('technician_id')
        .in('defect_id', defectIds);
      const techIds = [
        ...new Set(
          ((repairRows as unknown[]) ?? [])
            .map((r) => (r as Record<string, unknown>).technician_id as string)
            .filter(Boolean),
        ),
      ];
      if (techIds.length > 0) {
        const { data: techProfiles } = await supabase
          .from('profiles')
          .select('name, last_name')
          .in('id', techIds);
        const names = ((techProfiles as unknown[]) ?? [])
          .map((p) => {
            const r = p as Record<string, unknown>;
            return fullName({ name: r.name as string, last_name: r.last_name as string | null });
          })
          .filter(Boolean);
        techniciansInCharge = names.join(', ');
      }
    }
  }

  // 9. Per-repair category/progress/assigned-technician — read the 4 columns that
  //    already exist on the `repair` table, keyed by repair_id (the repair ids in
  //    scope come from the photos). The assigned technician name is resolved via
  //    profiles (id → name/last_name). This map is resolved AFTER the per-defect
  //    scope is applied (in generateAndDownloadRepairReport) so the report shows
  //    the values of the repair actually in scope.
  const repairProgressByRepairId: RepairPdfContext['repairProgressByRepairId'] = {};
  const repairIdsForProgress = [
    ...new Set(photos.map((p) => p.repairId).filter((id): id is string => Boolean(id))),
  ];
  if (repairIdsForProgress.length > 0) {
    const { data: repairRows } = await supabase
      .from('repair')
      .select('id, start_category, final_category, assigned_technician_id, progress_percent, blade_color')
      .in('id', repairIdsForProgress);

    // Resolve assigned technician names in one batch (id → fullName).
    const assignedTechIds = [
      ...new Set(
        ((repairRows as unknown[]) ?? [])
          .map((r) => (r as Record<string, unknown>).assigned_technician_id as string)
          .filter(Boolean),
      ),
    ];
    const techNameById: Record<string, string> = {};
    if (assignedTechIds.length > 0) {
      const { data: techProfiles } = await supabase
        .from('profiles')
        .select('id, name, last_name')
        .in('id', assignedTechIds);
      for (const tp of (techProfiles as unknown[]) ?? []) {
        const r = tp as Record<string, unknown>;
        const name = fullName({ name: r.name as string, last_name: r.last_name as string | null });
        if (r.id) techNameById[r.id as string] = name;
      }
    }

    for (const rr of (repairRows as unknown[]) ?? []) {
      const r = rr as Record<string, unknown>;
      const id = r.id as string;
      if (!id) continue;
      const assignedId = (r.assigned_technician_id as string) ?? null;
      repairProgressByRepairId[id] = {
        startCategory: numOrNull(r.start_category),
        finalCategory: numOrNull(r.final_category),
        progressPercent: numOrNull(r.progress_percent),
        assignedTechnicianName: assignedId ? techNameById[assignedId] || null : null,
        bladeColor: (r.blade_color as string) || null,
      };
    }
  }

  const signatureP = documentManagerSignatureService.getDataUrl((wf.manager_name as string) ?? '');
  const [blades, { technicianName, technicianEmail }, totalHH, reportedBy] = await Promise.all([
    bladesP,
    technicianP,
    totalHHP,
    reportedByP,
  ]);

  return {
    campaignName: (campaign.name as string) ?? NA,
    status: (campaign.status as string) ?? NA,
    createdAt: (campaign.created_at as string) ?? '',
    windFarmName: (wf.name as string) ?? NA,
    windFarmLocation: (wf.location as string) ?? NA,
    country: (wf.country as string) ?? '',
    client: (wf.client as string) ?? '',
    manufacturer: (turbine.manufacturer as string) ?? '',
    totalHH,
    reportedBy,
    techniciansInCharge,
    managerName: (wf.manager_name as string) ?? '',
    managerRole: (wf.manager_role as string) ?? '',
    managerSignature: await signatureP,
    turbineName: (turbine.name as string) ?? NA,
    turbineModel: (turbine.model as string) ?? NA,
    companyName: 'HG Windtec',
    technicianName,
    technicianEmail,
    repairStartedAt,
    repairCompletedAt,
    blades,
    defects,
    photos,
    failureZByRepair,
    bladeColor: null,
    finalCategory: null,
    progressPercent: null,
    assignedTechnicianName: null,
    repairProgressByRepairId,
  };
}
