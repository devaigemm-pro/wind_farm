import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn(), storage: { from: vi.fn() }, auth: { getSession: vi.fn() } } }));

// Guards the file splits: the public API of the services must not change.
describe('repair.service public API after the split', () => {
  it('exposes every method of repairService, the error class and the types module', async () => {
    const mod = await import('../repair.service');
    expect(Object.keys(mod.repairService).sort()).toEqual([
      'completeDefect', 'deleteRepairDefect', 'getRepairCampaign', 'getRepairSummary', 'getRepairTree',
      'listTechnicians', 'markDefectNotRepaired', 'movePhotoToStage', 'reopenDefect', 'setPhotoSelected',
      'setReportOrder', 'updateBladeColor', 'updateDefectFields', 'updateRepairProgress', 'updateRepairStatus',
      'uploadRepairPhoto',
    ]);
    expect(new mod.RepairServiceError('x', '42501').code).toBe('42501');
    expect(mod.PHOTO_BUCKET).toBe('inspection-photos');
  });
});

describe('repairReportPdf.service public API after the split', () => {
  it('keeps the exports other modules import', async () => {
    const mod = await import('../repairReportPdf.service');
    for (const n of ['clearRepairReportCache', 'getRepairsWithReport', 'downloadPersistedRepairReport', 'generateAndDownloadRepairReport', 'persistRepairReport']) {
      expect(typeof (mod as Record<string, unknown>)[n]).toBe('function');
    }
  });
});

describe('hoistCertification.service public API after the split', () => {
  it('exposes every method and the helpers other modules import', async () => {
    const mod = await import('../hoistCertification.service');
    expect(Object.keys(mod.hoistCertificationService).sort()).toEqual([
      'addTurbinesToGroup', 'getHoistCampaign', 'getHoistGroup', 'getHoistSummary', 'getHoistTree', 'getLabelPhoto',
      'getParentId', 'movePhotoBetweenItems', 'setHoistDetails', 'setItemPassed', 'setItemValue', 'setPhotoSelected',
      'setReportOrder', 'setReportText', 'updateHoistStatus', 'uploadHoistPhoto',
    ]);
    expect(new mod.HoistCertificationServiceError('x', '42501').code).toBe('42501');
    for (const n of ['hoistCondition', 'hoistCompleteness', 'hoistTreeCompleteness']) {
      expect(typeof (mod as Record<string, unknown>)[n]).toBe('function');
    }
    expect(Array.isArray(mod.HOIST_BRAKE_ALTERNATIVES)).toBe(true);
  });
});
