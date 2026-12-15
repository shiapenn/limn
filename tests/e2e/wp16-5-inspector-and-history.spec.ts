import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn } from './helpers.js';

test.describe('WP-16.5 Inspector Module & History Restore (UX-37, CP-13)', () => {
  test('right-hand inspector pane has 4-step level bar, next-step prompt, 5 arrow-key tabs with explainers, and link to history', async ({ page }) => {
    await ensureAdminLoggedIn(page);

    const listRes = await page.evaluate(async () => {
      const res = await fetch('/api/entries?visibility=all&page=1&limit=1', { credentials: 'same-origin' });
      return res.json();
    });
    const entryId = listRes.entries[0].id;

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/admin/entries/${encodeURIComponent(entryId)}`);

    // D-EDITOR-4: Structure lives inside Settings view
    const structureSection = page.locator('#ref-structure-section');
    await expect(structureSection).toBeHidden();
    await page.click('#ref-switch-settings');
    await expect(structureSection).toBeVisible();
    await expect(structureSection).toContainText('Captured');
    await expect(structureSection).toContainText('Tagged');
    await expect(structureSection).toContainText('Claimed');
    await expect(structureSection).toContainText('Grounded');
    await expect(page.locator('#ref-structure-next-step')).toBeVisible();
    await expect(page.locator('#ref-facets-list')).toBeVisible();
    await expect(page.locator('#ref-spans-list')).toBeVisible();
    await expect(page.locator('#ref-claims-list')).toBeVisible();
    await expect(page.locator('#ref-evidence-list')).toBeAttached();

    const historyBtn = page.locator('#ref-btn-history');
    await expect(historyBtn).toBeVisible();
  });

  test('/admin/entries/:id/history redirects to ?panel=history and restores an earlier revision as a new revision', async ({ page }) => {
    await ensureAdminLoggedIn(page);

    await page.goto('/admin/entries/new');
    await page.fill('#ref-field-title', 'History Restore Test Entry');
    await page.click('#ref-btn-source-toggle');
    await page.fill('#ref-field-body', 'Revision one body content.');
    await page.click('#ref-btn-save');
    await page.waitForURL((url) => /\/admin\/entries\/[^/]+$/.test(url.pathname) && !url.pathname.endsWith('/new'));
    await expect(page.locator('[data-c="toast"]').filter({ hasText: /saved/i }).first()).toBeVisible();

    const entryId = page.url().split('/').pop()!;
    await page.fill('#ref-field-body', 'Revision two body content.');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/api/entries/${entryId}/revisions`) && r.request().method() === 'POST' && r.ok()),
      page.click('#ref-btn-save'),
    ]);

    await page.goto(`/admin/entries/${encodeURIComponent(entryId)}/history`);
    await expect(page).toHaveURL(new RegExp(`/admin/entries/${entryId}\\?panel=history$`));
    await expect(page.locator('#ref-entries-drawer')).toBeVisible();

    const rows = page.locator('#ref-history-list [data-rev-id]');
    await expect(rows).toHaveCount(2);

    // Click older revision -> read-only banner -> Restore
    await rows.nth(1).click();
    await expect(page.locator('#ref-history-banner')).toBeVisible();
    await page.click('#ref-history-restore-btn');
    await expect(page.locator('[data-c="toast"]').filter({ hasText: /restored/i }).first()).toBeVisible();
    await expect(rows).toHaveCount(3);
  });
});
