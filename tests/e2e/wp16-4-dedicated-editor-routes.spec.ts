import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn } from './helpers.js';

test.describe('WP-16.4 Dedicated Editor Routes & Mobile Layout (UX-92, UX-93)', () => {
  test('/admin/entries/new starts empty with History button and 320px editor title is within 400px of top', async ({ page }) => {
    await ensureAdminLoggedIn(page);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/admin/entries/new');
    await expect(page.locator('#ref-field-title')).toBeVisible();
    await expect(page.locator('#ref-field-title')).toHaveValue('');
    // R10-10: new unsaved entry shows History button (empty state in drawer)
    await expect(page.locator('#ref-btn-history')).toBeVisible();

    // At 320px, editor comes first and #ref-field-title is within 400px of the top
    await page.setViewportSize({ width: 320, height: 640 });
    const titleBox = await page.locator('#ref-field-title').boundingBox();
    expect(titleBox).toBeTruthy();
    expect(titleBox!.y).toBeLessThan(400);
  });

  test('/admin/entries/:id loads that exact entry and returns 404 for unknown id', async ({ page }) => {
    await ensureAdminLoggedIn(page);

    // Fetch list of real entry IDs
    const entries = await page.evaluate(async () => {
      const res = await fetch('/api/entries?visibility=all&page=1&limit=5', { credentials: 'same-origin' });
      const data = await res.json();
      return data.entries || [];
    });
    expect(entries.length).toBeGreaterThan(0);

    const target = entries[entries.length - 1];
    await page.goto(`/admin/entries/${encodeURIComponent(target.id)}`);
    await expect(page.locator('#ref-field-title')).toHaveValue(target.title);

    // Unknown ID must return 404 (not default to first entry)
    const missingRes = await page.goto('/admin/entries/nonexistent-entry-id-99999');
    expect(missingRes?.status()).toBe(404);
  });

  test('320px History drawer toggle expands revision list on saved entry', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    const entries = await page.evaluate(async () => {
      const res = await fetch('/api/entries?visibility=all&page=1&limit=1', { credentials: 'same-origin' });
      const data = await res.json();
      return data.entries || [];
    });
    expect(entries.length).toBeGreaterThan(0);

    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`/admin/entries/${encodeURIComponent(entries[0].id)}`);

    const toggleBtn = page.locator('#ref-btn-history');
    const historyDrawer = page.locator('#ref-entries-drawer');
    await expect(toggleBtn).toBeVisible();
    await expect(historyDrawer).toBeHidden();

    await toggleBtn.click();
    await expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    await expect(historyDrawer).toBeVisible();
  });
});
