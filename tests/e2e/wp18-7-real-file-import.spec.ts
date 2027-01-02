import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn } from './helpers.js';

test.describe('WP-18.7 Real file import UI E2E (D2)', () => {
  test('uploads .md and corrupt .pdf in /admin/import, surfaces per-file error, and feeds parsed file into Settings -> Done', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/admin/import', { waitUntil: 'networkidle' });

    await page.setInputFiles('#import-files-input', [
      {
        name: 'synthetic-notes.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from('# Uploaded Architecture Note\n\nParsed from real file upload.', 'utf8'),
      },
      {
        name: 'corrupt.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('NOT_A_VALID_PDF', 'utf8'),
      },
    ]);

    await expect(page.locator('#import-files-status')).toContainText('1 file parsed, 1 error');
    await expect(page.locator('#import-files-errors')).toContainText('corrupt.pdf');
    await expect(page.locator('#import-files-list')).toContainText('Uploaded Architecture Note');

    await page.click('#btn-import-settings');
    await expect(page.locator('#import-step-settings')).toBeVisible();
    await page.click('#btn-commit-batch');
    await expect(page.locator('#import-step-done')).toBeVisible();
    await expect(page.locator('#import-done-summary')).toContainText('Imported 1 entry as a private draft.');
  });
});
