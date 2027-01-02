import { test, expect, type Page } from '@playwright/test';
import { ensureAdminLoggedIn, resetRuntimeSettings, safeGoto } from './helpers.js';

const LEGACY_BANNER_SELECTORS = [
  '#settings-status-banner',
  '#answering-thresholds-feedback',
  '#notify-test-result',
  '#visibility-exclusions-status',
  '#btn-save-visibility-exclusions',
  '#account-creds-notice',
  '#account-totp-notice',
  '#account-recovery-notice',
  '#account-sessions-notice',
  '#account-tokens-notice',
  '#account-tokens-list-notice',
  '#storage-save-status',
  '#storage-save-error',
  '#calibration-status-line',
  '#status-page-line',
  '#pages-status-line',
  '#appearance-import-feedback',
].join(', ');

async function expectUnifiedToast(
  page: Page,
  textPattern: string | RegExp,
  tone: 'neutral' | 'success' | 'danger'
) {
  const toast = page
    .locator(`#lp-toast-region [data-c="toast"][data-tone="${tone}"]`)
    .filter({ hasText: textPattern })
    .first();
  await expect(toast).toBeVisible({ timeout: 5000 });
  await expect(toast).toBeInViewport();
  const expectedRole = tone === 'danger' ? 'alert' : 'status';
  await expect(toast).toHaveAttribute('role', expectedRole);
  return toast;
}

test.describe.serial('R10-01: Global Toast Unification, Status Rebuild Fix & Visibility Single Save', () => {
  test.afterAll(async () => {
    await resetRuntimeSettings().catch(() => {});
  });

  test('1. Settings modules (Site, Answering, Providers, Appearance, Notifications, Backups, Home, Storage) emit unified toasts with zero legacy banners', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 900 });

    // Site
    await safeGoto(page, '/admin/settings/site');
    await expect(page.locator(LEGACY_BANNER_SELECTORS)).toHaveCount(0);
    await page.click('#btn-save-settings-module');
    await expectUnifiedToast(page, 'Saved.', 'success');

    // Answering: drift thresholds, Restore recommended resets to 0.82 / 0.55 / 0.90 with zero errors & emits toast, then Save
    await safeGoto(page, '/admin/settings/answering');
    await expect(page.locator(LEGACY_BANNER_SELECTORS)).toHaveCount(0);
    const consoleErrors: string[] = [];
    const failedResponses: string[] = [];
    page.on('pageerror', (e) => consoleErrors.push(e.message));
    page.on('response', (r) => {
      if (r.status() >= 400 && r.url().includes('/api/')) failedResponses.push(`${r.status()} ${r.url()}`);
    });
    await page.fill('#setting-tier1-floor', '0.70');
    await page.fill('#setting-tier2-floor', '0.45');
    await page.fill('#setting-facet-threshold', '0.80');
    await expect(page.locator('#tier1-warning')).toBeVisible();
    await page.click('#btn-restore-thresholds');
    await expect(page.locator('#setting-tier1-floor')).toHaveValue('0.82');
    await expect(page.locator('#setting-tier2-floor')).toHaveValue('0.55');
    await expect(page.locator('#setting-facet-threshold')).toHaveValue('0.90');
    await expect(page.locator('#tier1-warning')).toBeHidden();
    await expectUnifiedToast(page, /Restored recommended/i, 'neutral');
    await page.click('#btn-save-settings-module');
    await expectUnifiedToast(page, 'Saved.', 'success');
    expect(consoleErrors).toEqual([]);
    expect(failedResponses).toEqual([]);

    // Providers
    await safeGoto(page, '/admin/settings/providers');
    await expect(page.locator(LEGACY_BANNER_SELECTORS)).toHaveCount(0);
    await page.click('#btn-save-settings-module');
    await expectUnifiedToast(page, 'Saved.', 'success');

    // Appearance (Export, Import, Save)
    await safeGoto(page, '/admin/settings/appearance');
    await expect(page.locator(LEGACY_BANNER_SELECTORS)).toHaveCount(0);
    await page.click('#btn-export-theme-pack');
    await expectUnifiedToast(page, 'Exported pack JSON above.', 'neutral');
    await page.click('#btn-import-theme-pack');
    await expectUnifiedToast(page, 'Imported.', 'success');
    await page.click('#btn-save-settings-module');
    await expectUnifiedToast(page, 'Saved admin appearance.', 'success');

    // Notifications (Save + Test alert)
    await safeGoto(page, '/admin/settings/notifications');
    await expect(page.locator(LEGACY_BANNER_SELECTORS)).toHaveCount(0);
    await page.click('#btn-save-settings-module');
    await expectUnifiedToast(page, 'Saved.', 'success');
    await page.click('#btn-test-notification');
    await expectUnifiedToast(page, /Test alert/i, 'danger');

    // Backups (Save + Run drill + Download archive)
    await safeGoto(page, '/admin/settings/backups');
    await expect(page.locator(LEGACY_BANNER_SELECTORS)).toHaveCount(0);
    await page.click('#btn-save-settings-module');
    await expectUnifiedToast(page, 'Saved.', 'success');
    await page.click('#btn-run-backup-drill');
    await expectUnifiedToast(page, /Restore drill/i, 'danger');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#btn-export-archive'),
    ]);
    expect(download.suggestedFilename()).toMatch(/^limn-export-\d{4}-\d{2}-\d{2}\.json$/);
    await expectUnifiedToast(page, 'Archive download started.', 'success');

    // Home
    await safeGoto(page, '/admin/settings/home');
    await expect(page.locator(LEGACY_BANNER_SELECTORS)).toHaveCount(0);
    await page.click('#btn-save-settings-module');
    await expectUnifiedToast(page, 'Saved.', 'success');

    // Storage
    await safeGoto(page, '/admin/settings/storage');
    await expect(page.locator(LEGACY_BANNER_SELECTORS)).toHaveCount(0);
    await page.click('#btn-save-storage-settings');
    await expectUnifiedToast(page, 'Storage limits saved.', 'success');
  });

  test('2. Settings > Visibility has exactly ONE Save button that persists both crawler rules and private-detail exclusions', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await safeGoto(page, '/admin/settings/visibility');
    await expect(page.locator(LEGACY_BANNER_SELECTORS)).toHaveCount(0);

    // Exactly one Save button on the page
    await expect(page.locator('main button', { hasText: /^Save$/ })).toHaveCount(1);
    await expect(page.locator('#btn-save-settings-module')).toBeVisible();

    // Update BOTH crawler policy AND private-detail exclusions, then click the single Save button
    const aiCheckbox = page.locator('#setting-vis-ai-crawlers');
    const wasChecked = await aiCheckbox.isChecked();
    await page.locator('label:has(#setting-vis-ai-crawlers)').click();
    await page.fill('#structure-redaction-exclusions', 'Codename Orion\nSecret Vault');
    await page.click('#btn-save-settings-module');
    await expectUnifiedToast(page, 'Saved.', 'success');

    // Reload and verify BOTH persisted
    await page.reload({ waitUntil: 'networkidle' });
    expect(await page.locator('#setting-vis-ai-crawlers').isChecked()).toBe(!wasChecked);
    await expect(page.locator('#structure-redaction-exclusions')).toHaveValue('Codename Orion\nSecret Vault');

    // Restore original state
    await page.locator('label:has(#setting-vis-ai-crawlers)').click();
    await page.fill('#structure-redaction-exclusions', '');
    await page.click('#btn-save-settings-module');
    await expectUnifiedToast(page, 'Saved.', 'success');
  });

  test('3. Settings > Account emits unified toasts for credentials, TOTP, recovery codes, tokens, and sessions', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await safeGoto(page, '/admin/settings/account');
    await expect(page.locator(LEGACY_BANNER_SELECTORS)).toHaveCount(0);

    // Save credentials (wrong password -> danger toast)
    await page.fill('#account-current-password', 'not-the-right-password');
    await page.fill('#account-new-password', 'AnotherValidPass123!');
    await page.click('#btn-update-credentials');
    await expectUnifiedToast(page, /password|credentials/i, 'danger');

    // Re-enrol TOTP -> neutral toast, bad 6-digit code -> danger toast
    await page.click('#btn-reenrol-totp');
    await expectUnifiedToast(page, /Authenticator setup started/i, 'neutral');
    await page.fill('#account-totp-code', '000000');
    await page.click('#btn-confirm-totp');
    await expectUnifiedToast(page, /Invalid|code/i, 'danger');
    await page.click('#btn-cancel-totp');

    // Regenerate recovery codes -> success toast
    await page.click('#btn-regen-recovery');
    await expectUnifiedToast(page, 'Recovery codes regenerated.', 'success');

    // Create API token -> success toast; Revoke API token -> success toast
    await page.fill('#account-token-label', 'r10-01-toast-token');
    await page.click('#btn-create-token');
    await expectUnifiedToast(page, 'API token created.', 'success');
    const revokeBtn = page
      .locator('#account-tokens-container [data-c="Item"]', { hasText: 'r10-01-toast-token' })
      .first()
      .locator('button[data-revoke-token]');
    await revokeBtn.click();
    await page.click('#btn-account-revoke-token-confirm');
    await expectUnifiedToast(page, 'Token revoked.', 'success');

    // End other sessions -> success toast
    await page.click('#btn-revoke-other-sessions');
    await expectUnifiedToast(page, 'Other sessions signed out.', 'success');
  });

  test('4. Status (Rebuild site via POST /api/publish/now + Pause/Resume), Calibration (Save switches + Roll back), and Pages (Save) emit unified toasts', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);

    // Status: Rebuild site calls POST /api/publish/now and succeeds with toast
    await safeGoto(page, '/admin/status');
    await expect(page.locator(LEGACY_BANNER_SELECTORS)).toHaveCount(0);
    const [publishRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/publish/now') && r.request().method() === 'POST'),
      page.click('#status-rebuild-btn'),
    ]);
    expect(publishRes.status()).toBe(200);
    await expectUnifiedToast(page, 'Site rebuild queued.', 'success');

    // Status: Pause -> Resume automated answering
    page.once('dialog', (dlg) => dlg.accept());
    await page.click('#status-answering-toggle');
    await expectUnifiedToast(page, 'Automated answering paused.', 'success');
    await page.click('#status-answering-toggle');
    await expectUnifiedToast(page, 'Automated answering resumed.', 'success');

    // Calibration: Save switches + Roll back (toast persists across reload)
    const csrf = await page.evaluate(() => sessionStorage.getItem('lp_csrf_token') || '');
    const applyRes = await page.request.post('/api/calibration/apply', {
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      data: { parameter: 'tier1_floor', new_value: 0.84, evidence_count: 25, force: true },
    });
    expect(applyRes.status()).toBe(200);

    await safeGoto(page, '/admin/calibration');
    await expect(page.locator(LEGACY_BANNER_SELECTORS)).toHaveCount(0);
    await page.click('#btn-save-calibration-mechs');
    await expectUnifiedToast(page, 'Calibration switches saved.', 'success');

    const rollbackBtn = page.locator('#calibration-history-list button[data-rollback-id]').first();
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'load' }),
      rollbackBtn.click(),
    ]);
    await expectUnifiedToast(page, 'Change rolled back.', 'success');

    // About: Empty save -> danger toast + aria-invalid; Valid save -> persists success toast across reload
    await safeGoto(page, '/admin/pages');
    await expect(page.locator(LEGACY_BANNER_SELECTORS)).toHaveCount(0);
    await page.fill('#about-field-about', '   ');
    await page.fill('#about-field-now', '');
    await page.fill('#about-field-uses', '');
    await page.click('#btn-save-page-section');
    await expect(page.locator('#about-field-about')).toHaveAttribute('aria-invalid', 'true');
    await expectUnifiedToast(page, 'Content cannot be empty.', 'danger');

    await page.fill('#about-field-about', 'R10-01 verified About content.');
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'load' }),
      page.click('#btn-save-page-section'),
    ]);
    await expectUnifiedToast(page, 'Saved revision.', 'success');
  });

  test('5. Editor toasts ("No changes to save." and "Draft saved" + "Undo") render via unified toast.ts with design-system tokens', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await safeGoto(page, '/admin/entries/new');

    // Dirty draft save -> "Draft saved" success toast with Undo action button
    const uniqueTitle = `R10-01 Editor Toast ${Date.now().toString().slice(-5)}`;
    await page.fill('#ref-field-title', uniqueTitle);
    await page.click('#ref-btn-source-toggle');
    await page.fill('#ref-field-body', 'Testing editor Draft saved toast with Undo.');
    await page.click('#ref-btn-save');
    const savedToast = await expectUnifiedToast(page, 'Draft saved', 'success');
    const undoBtn = savedToast.locator('.lp-toast-action');
    await expect(undoBtn).toBeVisible();
    await expect(undoBtn).toContainText('Undo');
    await expect(savedToast).toHaveClass(/lp-toast/);

    const desktopPos = await page.locator('#lp-toast-region').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return {
        rightGap: Math.round(window.innerWidth - r.right),
        bottomGap: Math.round(window.innerHeight - r.bottom),
        width: Math.round(r.width),
      };
    });
    expect(desktopPos.rightGap).toBe(24);
    expect(desktopPos.bottomGap).toBe(24);
    expect(desktopPos.width).toBeLessThanOrEqual(360);

    // Clean save -> "No changes to save." neutral toast
    await page.click('#ref-btn-save');
    const cleanToast = await expectUnifiedToast(page, 'No changes to save.', 'neutral');
    await expect(cleanToast).toHaveClass(/lp-toast/);

    // Cleanup created draft
    await page.click('#ref-btn-delete');
    await expect(page.locator('#ref-delete-dialog')).toBeVisible();
    await page.click('#ref-delete-confirm');
    await page.waitForURL((url) => url.pathname === '/admin/entries');
  });
});
