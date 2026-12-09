/**
 * The 11 fixed repair stages (etapas de reparación) in strict order.
 *
 * Photos captured during a repair are stored in `inspection_photo` with
 * `repair_stage` set to one of these `key` values (null for inspection photos).
 * These are ALL the stages — the client confirmed there are no more.
 */

export interface RepairStage {
  key: string;
  labelEs: string;
  labelEn: string;
  order: number;
}

export const REPAIR_STAGES: readonly RepairStage[] = [
  { key: 'label', labelEs: 'Etiqueta', labelEn: 'Label', order: 1 },
  { key: 'failure_analysis', labelEs: 'Análisis de falla', labelEn: 'Failure analysis', order: 2 },
  { key: 'sanding', labelEs: 'Saneado', labelEn: 'Sanding', order: 3 },
  { key: 'lamination', labelEs: 'Laminación', labelEn: 'Lamination', order: 4 },
  { key: 'vacuum_system', labelEs: 'Sistema de vacío', labelEn: 'Vacuum system', order: 5 },
  { key: 'thermal_blanket', labelEs: 'Manta térmica inicio postcurado', labelEn: 'Thermal blanket (post-cure start)', order: 6 },
  { key: 'lamination_result', labelEs: 'Resultado de laminación', labelEn: 'Lamination result', order: 7 },
  { key: 'surface_post_lamination', labelEs: 'Ajustado de superficie post laminado', labelEn: 'Surface adjustment (post-lamination)', order: 8 },
  { key: 'filler_application', labelEs: 'Aplicación de filler', labelEn: 'Filler application', order: 9 },
  { key: 'surface_post_filler', labelEs: 'Ajustado de superficie post filler', labelEn: 'Surface adjustment (post-filler)', order: 10 },
  { key: 'paint_first_coat', labelEs: 'Aplicación de pintura', labelEn: 'Paint (first coat)', order: 11 },
] as const;

/** Ordered list of stage keys. */
export const REPAIR_STAGE_KEYS: readonly string[] = REPAIR_STAGES.map((s) => s.key);

/** Lookup map: stage key → RepairStage. */
export const REPAIR_STAGE_BY_KEY: Record<string, RepairStage> = REPAIR_STAGES.reduce(
  (acc, s) => {
    acc[s.key] = s;
    return acc;
  },
  {} as Record<string, RepairStage>,
);

/** Get the localized label for a repair stage key. */
export function getRepairStageLabel(key: string, locale: 'es' | 'en'): string {
  const stage = REPAIR_STAGE_BY_KEY[key];
  if (!stage) return key;
  return locale === 'es' ? stage.labelEs : stage.labelEn;
}

/**
 * The 21 repair stages as written by the technician app (NEW data model).
 *
 * These `stage_code` values are the source of truth for the `repair_stage` /
 * `repair_photo` tables and the `repair_stage_catalog` table. They differ from
 * the legacy `REPAIR_STAGES.key` values above (which mapped the old
 * inspection_photo.repair_stage column). This constant is used only as a
 * fallback when a work_order/defect has no `repair` row yet, so the UI can
 * still render the empty stages without querying the DB catalog.
 */
export interface RepairStageCatalogEntry {
  code: string;
  labelEs: string;
  labelEn: string;
  sortOrder: number;
  /** True when the stage belongs to an optional group (Interior lamination /
   *  Core installation). Optional stages are only part of the effective flow
   *  when the technician enabled the group (repair_stage.enabled = true). */
  optional: boolean;
}

/**
 * The 21 repair stages as defined in `repair_stage_catalog` (sort_order 1..21).
 *
 * Stages 4..13 belong to two OPTIONAL groups the technician activates in the
 * app (marked `optional: true`):
 *   - "Laminación interior": lam_int (header) + lam_int_vacio/manta/resultado/ajuste
 *   - "Instalación de núcleo": nucleo (header) + nucleo_vacio/manta/resultado/ajuste
 * The remaining stages are mandatory (`optional: false`).
 */
export const REPAIR_STAGE_CATALOG: readonly RepairStageCatalogEntry[] = [
  { code: 'etiqueta', labelEs: 'Etiqueta', labelEn: 'Label', sortOrder: 1, optional: false },
  { code: 'analisis_falla', labelEs: 'Análisis de daño', labelEn: 'Damage analysis', sortOrder: 2, optional: false },
  { code: 'saneado', labelEs: 'Saneado', labelEn: 'Sanding', sortOrder: 3, optional: false },
  { code: 'lam_int', labelEs: 'Laminación interior', labelEn: 'Interior lamination', sortOrder: 4, optional: true },
  { code: 'lam_int_vacio', labelEs: 'Sistema de vacío', labelEn: 'Vacuum system', sortOrder: 5, optional: true },
  { code: 'lam_int_manta', labelEs: 'Manta térmica inicio postcurado', labelEn: 'Thermal blanket (post-cure start)', sortOrder: 6, optional: true },
  { code: 'lam_int_resultado', labelEs: 'Resultado postcurado laminación', labelEn: 'Lamination post-cure result', sortOrder: 7, optional: true },
  { code: 'lam_int_ajuste', labelEs: 'Ajuste de laminación interior', labelEn: 'Interior lamination adjustment', sortOrder: 8, optional: true },
  { code: 'nucleo', labelEs: 'Instalación de núcleo', labelEn: 'Core installation', sortOrder: 9, optional: true },
  { code: 'nucleo_vacio', labelEs: 'Sistema de vacío', labelEn: 'Vacuum system', sortOrder: 10, optional: true },
  { code: 'nucleo_manta', labelEs: 'Manta térmica inicio post-curado', labelEn: 'Thermal blanket (post-cure start)', sortOrder: 11, optional: true },
  { code: 'nucleo_resultado', labelEs: 'Resultado post-curado núcleo', labelEn: 'Core post-cure result', sortOrder: 12, optional: true },
  { code: 'nucleo_ajuste', labelEs: 'Ajuste de núcleo', labelEn: 'Core adjustment', sortOrder: 13, optional: true },
  { code: 'laminacion', labelEs: 'Laminación exterior', labelEn: 'Exterior lamination', sortOrder: 14, optional: false },
  { code: 'sistema_vacio', labelEs: 'Sistema de vacío', labelEn: 'Vacuum system', sortOrder: 15, optional: false },
  { code: 'manta_termica', labelEs: 'Manta térmica inicio postcurado', labelEn: 'Thermal blanket (post-cure start)', sortOrder: 16, optional: false },
  { code: 'resultado_laminacion', labelEs: 'Resultado de laminación', labelEn: 'Lamination result', sortOrder: 17, optional: false },
  { code: 'ajuste_post_laminado', labelEs: 'Ajustado de superficie post laminado', labelEn: 'Surface adjustment (post-lamination)', sortOrder: 18, optional: false },
  { code: 'aplicacion_filler', labelEs: 'Aplicación de filler', labelEn: 'Filler application', sortOrder: 19, optional: false },
  { code: 'ajuste_post_filler', labelEs: 'Ajustado de superficie post filler', labelEn: 'Surface adjustment (post-filler)', sortOrder: 20, optional: false },
  { code: 'pintura_primera_mano', labelEs: 'Aplicación de pintura', labelEn: 'Paint (first coat)', sortOrder: 21, optional: false },
] as const;

/** Lookup map: stage code → catalog entry. */
export const REPAIR_STAGE_CATALOG_BY_CODE: Record<string, RepairStageCatalogEntry> =
  REPAIR_STAGE_CATALOG.reduce(
    (acc, s) => {
      acc[s.code] = s;
      return acc;
    },
    {} as Record<string, RepairStageCatalogEntry>,
  );

/**
 * Parque San Pedro: extra stages the technician app seeds after "Saneado"
 * (codes and numbering mirror the app, RepairStages.SAN_PEDRO_* in Repair.kt).
 * They are MANDATORY for the web: always shown, even if the app stored them
 * as an optional group not yet enabled. The stages that follow are shifted.
 */
export const SAN_PEDRO_STAGE_NUMBERS: Record<string, string> = {
  sp4: '4',
  // Stage 4 (updated in the app): flat sub-stages 4.1..4.9 (codes kept by the app).
  sp4_1: '4.1',
  sp4_1_1: '4.2',
  sp4_1_2: '4.3',
  sp4_1_3: '4.4',
  sp4_1_4: '4.5',
  sp4_1_5: '4.6',
  sp4_1_6: '4.7',
  sp4_1_7: '4.8',
  sp4_1_8: '4.9',
  sp5: '5',
  sp5_1: '5.1',
  sp5_1_1: '5.1.1',
  sp5_1_2: '5.1.2',
  sp5_1_3: '5.1.3',
  sp5_1_4: '5.1.4',
  sp5_1_5: '5.1.5',
};

/**
 * Header stage of each optional group (same list as the app's
 * RepairStages.OPTIONAL_HEADERS). A locked group shows only its header.
 */
export const OPTIONAL_GROUP_HEADERS: readonly string[] = ['lam_int', 'nucleo', 'sp4', 'sp5'];

/** True for the San Pedro extra stages (always visible on the web). */
export function isSanPedroStage(code: string): boolean {
  return code in SAN_PEDRO_STAGE_NUMBERS;
}

/** Visible number of the other stages in a San Pedro repair (shifted after 4 and 5). */
const SAN_PEDRO_SHIFTED_NUMBERS: Record<string, string> = {
  etiqueta: '1',
  analisis_falla: '2',
  saneado: '3',
  lam_int: '6',
  lam_int_vacio: '6.1',
  lam_int_manta: '6.2',
  lam_int_resultado: '6.3',
  lam_int_ajuste: '6.4',
  nucleo: '7',
  nucleo_vacio: '7.1',
  nucleo_manta: '7.2',
  nucleo_resultado: '7.3',
  nucleo_ajuste: '7.4',
  laminacion: '8',
  sistema_vacio: '9',
  manta_termica: '10',
  resultado_laminacion: '11',
  ajuste_post_laminado: '12',
  aplicacion_filler: '13',
  ajuste_post_filler: '14',
  pintura_primera_mano: '15',
};

/**
 * Number shown next to a stage. San Pedro repairs (they have stage `sp4`) use
 * the app numbering (4, 4.1, 4.1.1 … 5.1.5, then 6…15); other repairs keep
 * their sort_order as before.
 */
export function repairStageDisplayNumber(code: string, sortOrder: number, sanPedro: boolean): string {
  if (sanPedro) return SAN_PEDRO_STAGE_NUMBERS[code] ?? SAN_PEDRO_SHIFTED_NUMBERS[code] ?? String(sortOrder);
  return String(sortOrder);
}

/** Localized fallback label for a stage code (used when repair_stage.stage_label is null). */
export function getStageCatalogLabel(code: string, locale: 'es' | 'en'): string {
  const stage = REPAIR_STAGE_CATALOG_BY_CODE[code];
  if (!stage) return code;
  return locale === 'es' ? stage.labelEs : stage.labelEn;
}
