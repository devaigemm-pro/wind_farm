import { describe, expect, it } from 'vitest';

// Guards the file splits (no circular-import crashes, exports present).
describe('workflow modules load', () => {
  it('repair workflow parts', async () => {
    const helpers = await import('./repair-workflow/helpers');
    expect(helpers.STAGE_MIME).toBe('application/x-stage-id');
    expect(helpers.dragState.originStageId).toBeNull();
    for (const m of ['BladeGroupSection', 'DefectSection', 'StagesList', 'StageRow', 'PhotoCard']) {
      const mod = (await import(`./repair-workflow/${m}.tsx`)) as Record<string, unknown>;
      expect(typeof mod[m]).toBe('function');
    }
    expect(typeof (await import('./RepairWorkflow')).RepairWorkflow).toBe('function');
  });

  it('hoist workflow parts', async () => {
    const helpers = await import('./hoist-workflow/helpers');
    expect(helpers.ITEM_MIME).toBe('application/x-hoist-item-code');
    expect(helpers.dragState.originItemCode).toBeNull();
    for (const m of ['StepSection', 'ItemRow', 'HoistDetailsPanel', 'PhotoCard']) {
      const mod = (await import(`./hoist-workflow/${m}.tsx`)) as Record<string, unknown>;
      expect(typeof mod[m]).toBe('function');
    }
    expect(typeof (await import('./HoistCertificationWorkflow')).HoistCertificationWorkflow).toBe('function');
  });
});

describe('annotate step modules load', () => {
  it('exposes the step, its state hook and every region', async () => {
    expect(typeof (await import('../components/organisms/AnnotateStep')).AnnotateStep).toBe('function');
    expect(typeof (await import('../components/organisms/annotate-step/useAnnotateStep')).useAnnotateStep).toBe('function');
    const views = (await import('../components/organisms/annotate-step/views')) as Record<string, unknown>;
    for (const n of ['AnnotateSidebar', 'AnnotateMainViewer', 'AnnotateRightPanel', 'BladeConfirmModal']) {
      expect(typeof views[n]).toBe('function');
    }
  });
});
