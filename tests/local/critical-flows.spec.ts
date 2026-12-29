import { test, expect, type Page } from '@playwright/test';

/**
 * Critical flows against the LOCAL Supabase in Docker (data cloned from prod).
 * Read-only except where noted. Run with: pnpm test:e2e:local
 * Requires: local stack up, `dist/` built against 127.0.0.1:54331 and served on :4173
 * (see docs/ENVIRONMENTS.md). IDs can be overridden with env vars.
 */
const EMAIL = process.env.E2E_EMAIL ?? 'dev@local.test';
const PASSWORD = process.env.E2E_PASSWORD ?? 'dev12345';
const REPAIR_CAMPAIGN = process.env.E2E_REPAIR_CAMPAIGN ?? 'd08b1960-fe39-41e5-96ba-4814af03052e';
const HOIST_CAMPAIGN = process.env.E2E_HOIST_CAMPAIGN ?? '9dcc5433-5f6c-41f6-8bbe-04316fa6698d';
const INSPECTION = process.env.E2E_INSPECTION ?? '325edf67-9b4b-4a7d-9c44-d455187eee83';

async function login(page: Page) {
  await page.goto('/');
  await page.getByPlaceholder('you@company.com').fill(EMAIL);
  await page.getByPlaceholder('••••••••').fill(PASSWORD);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForURL(/\/dashboard/);
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

test.describe('critical flows (local)', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('dashboard shows KPIs', async ({ page }) => {
    const errors = collectErrors(page);
    await expect(page.getByRole('heading', { name: 'Panel', level: 1 })).toBeVisible();
    await expect(page.getByText('Turbinas')).toBeVisible();
    expect(errors, errors.join(' // ')).toEqual([]);
  });

  test('repair workflow opens a blade and a defect with its stages', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(`/repairs/${REPAIR_CAMPAIGN}`);
    await expect(page.getByRole('heading', { name: 'Flujo de Reparación' })).toBeVisible();
    await page.getByRole('button', { name: /^Pala Nº/ }).first().click();
    await page.getByRole('button', { name: /^A\d+ / }).first().click();
    await expect(page.getByText('Seleccionadas para el informe').first()).toBeVisible();
    await expect(page.getByText('Algo salió mal')).toHaveCount(0);
    expect(errors, errors.join(' // ')).toEqual([]);
  });

  test('hoist certification shows details and steps', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(`/hoist-certification/${HOIST_CAMPAIGN}`);
    await expect(page.getByText('Datos del polipasto')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Preparativos/ })).toBeVisible();
    expect(errors, errors.join(' // ')).toEqual([]);
  });

  test('uploads: picking a campaign loads its blades (progress RPC)', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/inspections/upload');
    await page.getByRole('combobox', { name: 'Selecciona campaña' }).selectOption({ label: 'CI251 - FDM-T02 - 31-08-2026' });
    await expect(page.getByRole('radio', { name: 'Pala 1' })).toBeVisible();
    expect(errors, errors.join(' // ')).toEqual([]);
  });

  test('annotate step renders thumbnails, navigation and the edit popover', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(`/inspections/${INSPECTION}/workflow?step=2`);
    await expect(page.locator('.annotate-viewer')).toBeVisible();
    await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Guardar' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar' }).first().click();
    expect(errors, errors.join(' // ')).toEqual([]);
  });

  test('results step opens the export panel', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(`/inspections/${INSPECTION}/workflow?step=4`);
    await page.getByRole('button', { name: 'Exportar' }).click();
    await expect(page.getByRole('button', { name: 'Generate PDF' })).toBeVisible();
    expect(errors, errors.join(' // ')).toEqual([]);
  });
});
