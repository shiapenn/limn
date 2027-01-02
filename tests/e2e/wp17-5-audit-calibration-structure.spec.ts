import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn, safeGoto, resetRuntimeSettings } from './helpers.js';

test.describe.serial('WP-17.5: Audit Contradictions, Calibration & Structure (/admin/audit, /admin/calibration, /admin/structure)', () => {
  test.afterAll(async () => {
    await resetRuntimeSettings().catch(() => {});
  });

  test('Contradictions tab runs check, Calibration applies and rolls back a change, and Structure saves exclusions', async ({ page }) => {
    await ensureAdminLoggedIn(page);

    // 1. Audit > Contradictions
    await safeGoto(page, '/admin/audit?status=contradictions', { waitUntil: 'networkidle' });
    await expect(page.locator('#audit-conflicts-section')).toBeVisible();
    await page.click('#btn-detect-conflicts');
    await expect(page.locator('#audit-contradictions-panel')).toHaveAttribute('data-contradictions-state', /clean|found/);

    // 2. Calibration: apply a parameter change via API and roll it back via UI
    await page.waitForLoadState('networkidle');
    const csrf = await page.evaluate(() => sessionStorage.getItem('lp_csrf_token') || '');
    const applyRes = await page.request.post('/api/calibration/apply', {
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      data: { parameter: 'tier1_floor', new_value: 0.84, evidence_count: 25, force: true },
    });
    expect(applyRes.status()).toBe(200);

    await safeGoto(page, '/admin/calibration');
    await expect(page.locator('h1')).toContainText('Calibration');
    await expect(page.locator('#calibration-history-list')).toContainText('tier1_floor');
    const rollbackBtn = page.locator('#calibration-history-list button[data-rollback-id]').first();
    await expect(rollbackBtn).toBeVisible();
    await Promise.all([
      page.waitForLoadState('networkidle'),
      rollbackBtn.click(),
    ]);
    await page.waitForTimeout(300);
    await expect(page.locator('h1')).toContainText('Calibration');

    // 3. Structure is read-only profiles reference; redaction exclusions live in Settings > Visibility (WP-18.11 V26)
    await safeGoto(page, '/admin/structure', { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toContainText('Structure');
    await expect(page.locator('#structure-profiles-list')).toBeVisible();
    await safeGoto(page, '/admin/settings/visibility', { waitUntil: 'networkidle' });
    await page.fill('#structure-redaction-exclusions', 'Project Falcon\nCodename Aurora');
    await page.click('#btn-save-settings-module');
    await expect(page.locator('#lp-toast-region [data-c="toast"][data-tone="success"]', { hasText: 'Saved.' })).toBeVisible();
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('#structure-redaction-exclusions')).toHaveValue('Project Falcon\nCodename Aurora');
  });
});
