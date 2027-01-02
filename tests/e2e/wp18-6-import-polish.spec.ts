import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn } from './helpers.js';

test.describe('WP-18.6 / R10-04 Import stepper polish E2E (D2)', () => {
  test('walks Upload files -> Settings (batch Entry Settings, no items/Include/Leave out/Change type) -> Done screen with 2 next actions', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/admin/import', { waitUntil: 'networkidle' });

    // Step 1: Upload files (no paste textarea, 1 file = 1 entry)
    await expect(page.locator('#import-paste-area')).toHaveCount(0);
    await expect(page.locator('#import-stepper')).toContainText('Step 1 of 2 · Upload files');
    await page.setInputFiles('#import-files-input', [
      {
        name: 'note-one.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from('# Note One\n\nFirst body.\n\n---\n\nStill Note One.', 'utf8'),
      },
      {
        name: 'note-two.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from('# Note Two\n\nSecond body.', 'utf8'),
      },
    ]);
    await expect(page.locator('#import-files-list [data-import-file]')).toHaveCount(2);
    await page.click('#btn-import-settings');

    // Step 2: Settings
    await expect(page.locator('#import-step-settings')).toBeVisible();
    await expect(page.locator('#import-stepper')).toContainText('Step 2 of 2 · Settings');
    await expect(page.locator('#import-settings-summary')).toHaveText('2 files selected');

    await page.selectOption('#import-field-profile', 'decision-record');
    await page.fill('#import-field-date', '2026-10-15');
    expect(await page.locator('#import-field-profile').inputValue()).toBe('decision-record');
    expect(await page.locator('#import-field-date').inputValue()).toBe('2026-10-15');

    // Commit -> dedicated Done screen with V121 2-action footer (View entries + Import more, no Contradictions)
    await page.click('#btn-commit-batch');
    await expect(page.locator('#import-step-done')).toBeVisible();
    await expect(page.locator('#import-step-settings')).toBeHidden();
    await expect(page.locator('#import-done-summary')).toContainText('Imported 2 entries as private drafts.');

    await expect(page.locator('#btn-import-view-entries')).toBeVisible();
    await expect(page.locator('#btn-import-another')).toBeVisible();
    await expect(page.locator('#btn-import-return-today')).toHaveCount(0);
    await expect(page.locator('#import-step-done a[href*="/admin/audit"]')).toHaveCount(0);

    // Clicking "Import more" resets cleanly to Step 1
    await page.click('#btn-import-another');
    await expect(page.locator('#import-step-add')).toBeVisible();
    await expect(page.locator('#import-step-done')).toBeHidden();
    await expect(page.locator('#import-files-list [data-import-file]')).toHaveCount(0);
  });
});
