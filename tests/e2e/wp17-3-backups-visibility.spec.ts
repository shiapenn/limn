import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn, resetRuntimeSettings } from './helpers.js';

test.describe.serial('WP-17.3: Backups, Export & Visibility (/admin/settings/backups, /admin/settings/visibility)', () => {
  test.afterAll(async () => { await resetRuntimeSettings().catch(() => {}); });
  test('Backups shows honest availability, named archive export, and Visibility updates /robots.txt', async ({ page }) => {
    await ensureAdminLoggedIn(page);

    // 1. Backups page
    await page.goto('/admin/settings/backups');
    await expect(page.locator('h1')).toContainText('Backups');
    await expect(page.locator('#btn-export-archive')).toHaveAttribute('href', '/api/settings/export');

    // Verify export returns Content-Disposition with a named archive filename
    const exportRes = await page.request.get('/api/settings/export');
    expect(exportRes.status()).toBe(200);
    const cd = exportRes.headers()['content-disposition'] || '';
    expect(cd).toMatch(/attachment;\s*filename="limn-export-\d{4}-\d{2}-\d{2}\.json"/);

    // Clicking restore drill without destination shows honest plain-language toast
    await page.click('#btn-run-backup-drill');
    await expect(page.locator('#lp-toast-region [data-c="toast"]', { hasText: /not enabled|passed/i })).toBeVisible();

    // 2. Visibility page & dynamic /robots.txt
    await page.goto('/admin/settings/visibility');
    await expect(page.locator('h1')).toContainText('Visibility');

    // Default robots.txt disallows /admin, /api, /ask/status
    const robotsDefault = await (await page.request.get('/robots.txt')).text();
    expect(robotsDefault).toContain('Disallow: /admin');
    expect(robotsDefault).toContain('Disallow: /api');
    expect(robotsDefault).toContain('Disallow: /ask/status');
    expect(robotsDefault).not.toContain('User-agent: GPTBot');

    // Enable AI crawler blocking and save
    await page.locator('label:has(#setting-vis-ai-crawlers)').click();
    await page.click('#btn-save-settings-module');
    await expect(page.locator('#lp-toast-region [data-c="toast"][data-tone="success"]', { hasText: 'Saved.' })).toBeVisible();

    const robotsAiBlocked = await (await page.request.get('/robots.txt')).text();
    expect(robotsAiBlocked).toContain('User-agent: GPTBot');
    expect(robotsAiBlocked).toContain('User-agent: ClaudeBot');

    // Restore default
    await page.locator('label:has(#setting-vis-ai-crawlers)').click();
    await page.click('#btn-save-settings-module');
    await expect(page.locator('#lp-toast-region [data-c="toast"][data-tone="success"]', { hasText: 'Saved.' })).toBeVisible();
  });
});
