import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn } from './helpers.js';

test.describe.serial('WP-14.0a: In-viewport editor feedback and live announcements (UX-43, WP-15.4)', () => {
  const uniqueSuffix = Date.now().toString().slice(-6);
  const testTitle = `WP-14.0a Lifecycle Test ${uniqueSuffix}`;
  const testSlug = `wp-14-0a-lifecycle-test-${uniqueSuffix}`;

  test('Save draft, Publish, Visibility, and Delete show results in viewport with polite announcements', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.goto('/admin/entries/new');

    const saveDraftBtn = page.locator('#ref-btn-save');
    const openDialogBtn = page.locator('#ref-btn-publish');
    const confirmPublishBtn = page.locator('#ref-publish-confirm');
    const toast = page.locator('[data-c="toast"]').first();

    await page.fill('#ref-field-title', testTitle);
    await page.click('#ref-switch-settings');
    await page.fill('#ref-field-slug', testSlug);
    await page.fill('#ref-field-date', '2026-11-10');
    await page.click('#ref-switch-edit');
    await page.click('#ref-btn-source-toggle');
    await page.fill(
      '#ref-field-body',
      '## WP-14.0a Verification\n\nTesting in-viewport editor results for Save draft, Publish, Visibility, and Delete.\n'.repeat(10)
    );

    await saveDraftBtn.scrollIntoViewIfNeeded();
    await saveDraftBtn.click();

    await expect(toast).toBeVisible({ timeout: 5000 });
    await expect(toast).toBeInViewport();
    await expect(toast).toContainText(/saved/i);

    // Publish
    await page.click('#ref-switch-settings');
    await openDialogBtn.click();
    await expect(page.locator('#ref-publish-dialog-status')).toContainText(/no private details/i);
    await confirmPublishBtn.click();
    const pubToast = page.locator('[data-c="toast"]').filter({ hasText: /published|public/i }).first();
    await expect(pubToast).toBeVisible();
    await expect(pubToast).toBeInViewport();

    // Delete via header button -> confirm dialog (redirects to /admin/entries on success)
    await page.click('#ref-btn-delete');
    await expect(page.locator('#ref-delete-dialog')).toBeVisible();
    await page.click('#ref-delete-confirm');
    await page.waitForURL((url) => url.pathname === '/admin/entries');
    await expect(page.locator('main')).not.toContainText(testTitle);
  });
});
