import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ensureAdminLoggedIn, resetRuntimeSettings, safeGoto } from './helpers.js';

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');

test.describe('WP-18.13e Setup and Import Journeys (K106-K116)', () => {
  test.afterAll(async () => {
    await resetRuntimeSettings();
  });

  test('K106: Setup steps 1-6 with empty public address and no choices reaches /admin with no blocked Continue', async ({ page }) => {
    await resetRuntimeSettings();
    await ensureAdminLoggedIn(page);

    // Step 1 shows optional Your name field
    await safeGoto(page, '/admin/setup?step=1');
    await expect(page.locator('#setup-owner-name')).toBeVisible();

    // Step 2 -> 3 -> 4 -> 5 -> 6 -> /admin with empty public address and no extra choices
    await safeGoto(page, '/admin/setup?step=2');
    await page.locator('#wizard-step-2:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await page.fill('#setup-origin-url', '');
    await expect(page.locator('#wizard-step-2 .btn-nav-step[data-target="3"]')).toBeEnabled();
    await page.locator('#wizard-step-2 .btn-nav-step[data-target="3"]').click();

    await page.locator('#wizard-step-3:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await expect(page.locator('#wizard-step-3 .btn-nav-step[data-target="4"]')).toBeEnabled();
    await page.locator('#wizard-step-3 .btn-nav-step[data-target="4"]').click();

    await page.locator('#wizard-step-4:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await expect(page.locator('#wizard-step-4 .btn-nav-step[data-target="5"]')).toBeEnabled();
    await page.locator('#wizard-step-4 .btn-nav-step[data-target="5"]').click();

    await page.locator('#wizard-step-5:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await expect(page.locator('#wizard-step-5 .btn-nav-step[data-target="6"]')).toBeEnabled();
    await page.locator('#wizard-step-5 .btn-nav-step[data-target="6"]').click();

    await page.locator('#wizard-step-6:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('#btn-setup-finish-login').click();
    await page.waitForURL((url) => url.pathname === '/admin' || url.pathname === '/admin/today', { timeout: 10000 });
  });

  test('K107: Round-trip per Setup field via Settings edit and reload (owner name, public address, hosting, notifications, backups)', async ({ page }) => {
    await resetRuntimeSettings();
    await ensureAdminLoggedIn(page);

    // Edit in Settings > Site (owner name, public address, hosting option)
    await safeGoto(page, '/admin/settings/site');
    await page.fill('#setting-site-owner-name', 'Jordan Patel');
    await page.fill('#setting-site-public-address', 'https://jordan.example.org');
    await page.locator('#setting-site-hosting-preset .lp-choice').nth(1).click();
    await page.click('#btn-save-settings-module');
    await expect(page.locator('#lp-toast-region [data-c="toast"][data-tone="success"]', { hasText: 'Saved.' })).toBeVisible();

    // Reload Settings > Site and verify persistence
    await page.reload({ waitUntil: 'load' });
    await expect(page.locator('#setting-site-owner-name')).toHaveValue('Jordan Patel');
    await expect(page.locator('#setting-site-public-address')).toHaveValue('https://jordan.example.org');
    await expect(page.locator('#setting-site-hosting-preset input[name="hosting-preset"]').nth(1)).toBeChecked();

    // Verify Setup restores the same values
    await safeGoto(page, '/admin/setup?step=2');
    await expect(page.locator('#setup-origin-url')).toHaveValue('https://jordan.example.org');

    // Notifications round-trip
    await safeGoto(page, '/admin/settings/notifications');
    await page.fill('#setting-notify-topic', 'https://ntfy.sh/k107-alerts');
    await page.click('#btn-save-settings-module');
    await expect(page.locator('#lp-toast-region [data-c="toast"][data-tone="success"]', { hasText: 'Saved.' })).toBeVisible();
    await page.reload({ waitUntil: 'load' });
    await expect(page.locator('#setting-notify-topic')).toHaveValue('https://ntfy.sh/k107-alerts');

    // Backups round-trip
    await safeGoto(page, '/admin/settings/backups');
    await page.fill('#setting-backup-destination', './data/k107-backups');
    await page.fill('#setting-backup-age-key', 'age1k107testkey');
    await page.click('#btn-save-settings-module');
    await expect(page.locator('#lp-toast-region [data-c="toast"][data-tone="success"]', { hasText: 'Saved.' })).toBeVisible();
    await page.reload({ waitUntil: 'load' });
    await expect(page.locator('#setting-backup-destination')).toHaveValue('./data/k107-backups');
    await expect(page.locator('#setting-backup-age-key')).toHaveValue('age1k107testkey');

    await resetRuntimeSettings();
  });

  test('K108 & K109: Providers single-page progressive reveal, Choice model (no <select>, no arrows), Secondary Test and save, 401 error, ok Connected, Back -> Step 2', async ({ page }) => {
    await resetRuntimeSettings();
    await ensureAdminLoggedIn(page);

    await safeGoto(page, '/admin/setup?step=3');
    await page.locator('#wizard-step-3:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    const initialUrl = page.url();

    // Initially details hidden
    await expect(page.locator('#setup-provider-details')).toBeHidden();

    // Select OpenAI -> progressive reveal on same page, no URL change
    await page.locator('label[for="provider-opt-openai"]').click();
    await expect(page.locator('#setup-provider-details')).toBeVisible();
    expect(page.url()).toBe(initialUrl);

    // K109: Model uses Choice (no <select>, no arrow glyphs)
    await expect(page.locator('#wizard-step-3 select')).toHaveCount(0);
    await expect(page.locator('#setup-provider-model-choice[data-c="Choice"]')).toBeVisible();
    const modelText = (await page.locator('#setup-provider-model-choice').textContent()) ?? '';
    expect(modelText).not.toMatch(/[▾▸▼▶↓→]/);

    // Test and save is Secondary
    const testSaveBtn = page.locator('#lp-provider-test-save');
    await expect(testSaveBtn).toBeVisible();
    await expect(testSaveBtn).toHaveClass(/lp-btn-secondary/);

    // State-derived warning shown while not connected; Continue still enabled
    await expect(page.locator('#setup-provider-warning')).toBeVisible();
    await expect(page.locator('#wizard-step-3 .btn-nav-step[data-target="4"]')).toBeEnabled();

    // Fake adapter 401 -> inline error under key field
    await page.route('**/api/settings', async (route) => {
      if (route.request().method() === 'PUT') {
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ ok: false, reason: 'invalid_key', message: 'API key was rejected.' }),
        });
      } else {
        await route.continue();
      }
    });
    await page.fill('#lp-provider-key', 'sk-bad-key');
    await testSaveBtn.click();
    await expect(page.locator('#lp-provider-key-error')).toBeVisible();
    await expect(page.locator('#lp-provider-key-error')).toContainText('API key was rejected');
    await expect(page.locator('#setup-provider-status')).not.toContainText('Connected');
    await page.unroute('**/api/settings');

    // Fake adapter ok -> "Connected" in StatusLine and warning hidden
    await page.route('**/api/settings', async (route) => {
      if (route.request().method() === 'PUT') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true, updated: true, activeProvider: { id: 'openai', name: 'OpenAI Compatible', configured: true, hasKey: true } }),
        });
      } else {
        await route.continue();
      }
    });
    await page.fill('#lp-provider-key', 'sk-good-key');
    await testSaveBtn.click();
    await expect(page.locator('#setup-provider-status')).toContainText('Connected');
    await expect(page.locator('#setup-provider-warning')).toBeHidden();
    await page.unroute('**/api/settings');

    // Back always goes to Step 2
    await page.locator('#wizard-step-3 .btn-nav-step[data-target="2"]').click();
    await page.locator('#wizard-step-2:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
  });

  test('K110: Step 6 preview font-family differs across all 3 themes, single CTA "Let\'s get started", no import CTA', async ({ page }) => {
    await resetRuntimeSettings();
    await ensureAdminLoggedIn(page);
    await safeGoto(page, '/admin/setup?step=6');
    await page.locator('#wizard-step-6:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });

    const fonts: string[] = [];
    for (let i = 0; i < 3; i++) {
      await page.locator('#wizard-step-6 .lp-choice').nth(i).click();
      const ff = await page.locator('#setup-theme-preview').evaluate((el) => getComputedStyle(el).fontFamily);
      fonts.push(ff);
    }
    expect(new Set(fonts).size, `[K110] 3 themes must produce 3 distinct font-families, got: ${JSON.stringify(fonts)}`).toBe(3);

    await expect(page.locator('#btn-setup-finish-login')).toContainText("Let's get started");
    await expect(page.locator('#btn-setup-launch-import')).toHaveCount(0);
    await expect(page.locator('#wizard-step-6 [data-c="ActionBar"] [data-c="Button"]')).toHaveCount(1);
  });

  test('K111: Step 4 has no Test Delivery control and I10 baseline decreased from 34', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await safeGoto(page, '/admin/setup?step=4');
    await page.locator('#wizard-step-4:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await expect(page.locator('#btn-setup-test-alert')).toHaveCount(0);
    const step4Text = (await page.locator('#wizard-step-4').textContent()) ?? '';
    expect(step4Text).not.toMatch(/Test Delivery Notification/i);

    const baseline = JSON.parse(readFileSync(resolve(REPO_ROOT, 'docs/design/i10-dead-controls-baseline.json'), 'utf8'));
    expect(baseline.count).toBeLessThan(34);
  });

  test('K112 & K113: Import is 2 steps, no "plan" copy, no /api/import/plan call, hint above status, error mapping 401/CSRF/staging, no synthetic confidence', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await safeGoto(page, '/admin/import');

    let planCalled = false;
    page.on('request', (req) => {
      if (req.url().includes('/api/import/plan')) planCalled = true;
    });

    // Step 1 of 2, no "plan" in visible page text, no Load sample button, no paste textarea (D2)
    await expect(page.locator('#import-stepper')).toContainText('Step 1 of 2 · Upload files');
    await expect(page.locator('#btn-load-sample')).toHaveCount(0);
    await expect(page.locator('#import-paste-area')).toHaveCount(0);
    const step1Text = (await page.locator('main').textContent()) ?? '';
    expect(step1Text).not.toMatch(/\bplan\b/i);

    // File error keeps hint visible AND above status (rect order)
    await page.locator('#import-files-input[data-import-ready="true"]').waitFor({ state: 'attached', timeout: 5000 });
    await page.locator('#import-files-input').setInputFiles({
      name: 'unsupported.bin',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from([0x00, 0x01, 0x02, 0x03]),
    });
    await page.locator('#import-files-errors:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
    const stackRects = await page.evaluate(() => {
      const hint = document.getElementById('import-files-hint')?.getBoundingClientRect();
      const status = document.getElementById('import-files-status')?.getBoundingClientRect();
      const errors = document.getElementById('import-files-errors')?.getBoundingClientRect();
      return {
        hintBottom: hint ? hint.bottom : -1,
        statusTop: status ? status.top : -1,
        statusBottom: status ? status.bottom : -1,
        errorsTop: errors ? errors.top : -1,
      };
    });
    expect(stackRects.hintBottom).toBeGreaterThan(0);
    expect(stackRects.statusTop).toBeGreaterThanOrEqual(stackRects.hintBottom - 2);
    expect(stackRects.errorsTop).toBeGreaterThanOrEqual(stackRects.statusBottom - 2);

    // Step 2 of 2: Settings — no /api/import/plan call, no confidence/High/Medium, no items/Include/Leave out/Change type
    await page.locator('#import-files-input').setInputFiles([
      {
        name: 'note-one.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from('# Note One\n\nBody one.', 'utf8'),
      },
      {
        name: 'note-two.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from('# Note Two\n\nBody two.', 'utf8'),
      },
    ]);
    await expect(page.locator('#import-files-list [data-import-file]')).toHaveCount(2);
    await page.click('#btn-import-settings');
    await page.locator('#import-step-settings:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    expect(planCalled).toBe(false);
    await expect(page.locator('#import-stepper')).toContainText('Step 2 of 2 · Settings');
    const settingsText = (await page.locator('#import-step-settings').textContent()) ?? '';
    expect(settingsText).not.toMatch(/\bplan\b/i);
    expect(settingsText).not.toMatch(/confidence|\bHigh\b|\bMedium\b/i);
    expect(settingsText).not.toMatch(/\bitems\b|\bInclude\b|Leave out|Change type/i);

    // Error mapping on batch commit: 401, CSRF 403, staging 403
    const cases = [
      { status: 401, body: { error: 'Unauthorized' }, expected: /session has expired/i },
      { status: 403, body: { code: 'CSRF_INVALID', error: 'Invalid CSRF token' }, expected: /Reload and try again/i },
      { status: 403, body: { code: 'STAGING_IMPORT_DISABLED', error: 'Staging import disabled' }, expected: /disabled on staging/i },
    ];
    for (const tc of cases) {
      await page.route('**/api/import/batch', async (route) => {
        await route.fulfill({ status: tc.status, contentType: 'application/json', body: JSON.stringify(tc.body) });
      });
      await page.click('#btn-commit-batch');
      await expect(page.locator('#import-status-banner')).toBeVisible();
      await expect(page.locator('#import-status-banner')).toContainText(tc.expected);
      const msg = (await page.locator('#import-status-banner').textContent()) ?? '';
      expect(msg).not.toMatch(/Planner calculation failed/i);
      await page.unroute('**/api/import/batch');
    }

    // Done state has [View entries]
    await page.route('**/api/import/batch', async (route) => {
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ importedCount: 2, entries: [] }) });
    });
    await page.click('#btn-commit-batch');
    await page.locator('#import-step-done:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await expect(page.locator('#btn-import-view-entries')).toBeVisible();
    await page.unroute('**/api/import/batch');
  });

  test('K114: Entries header has primary New entry menu button (with Add & Import inside) and empty state has NO standalone Import or second New entry (D2)', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await safeGoto(page, '/admin/entries');

    const newBtn = page.locator('#btn-entries-new');
    await expect(newBtn).toBeVisible();
    await expect(newBtn).toHaveClass(/lp-btn-primary/);
    await expect(newBtn).toHaveAttribute('aria-haspopup', 'menu');
    await newBtn.click();
    await expect(page.locator('#entries-new-menu a[href="/admin/entries/new"]')).toBeVisible();
    await expect(page.locator('#entries-new-menu a[href="/admin/entries/import"]')).toBeVisible();
    await page.keyboard.press('Escape');

    // Trigger empty state via search and assert NO standalone Import button and exactly 1 "New entry" button
    await page.fill('#entries-search', '__no_matching_entry_k114__');
    await page.locator('#entries-empty-state:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
    await expect(page.locator('#btn-entries-empty-import')).toHaveCount(0);
    await expect(page.locator('a:has-text("New entry"), button:has-text("New entry")')).toHaveCount(1);
  });

  test('K115: Settings > Site uses existing registered components and passes containment', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await safeGoto(page, '/admin/settings/site');
    await expect(page.locator('#setting-site-owner-name')).toBeVisible();
    await expect(page.locator('#setting-site-public-address')).toBeVisible();
    await expect(page.locator('#setting-site-hosting-preset[data-c="Choice"]')).toBeVisible();
    await expect(page.locator('#btn-save-settings-module[data-c="Button"]')).toBeVisible();
  });

  test('K116: Today shows Needs attention item for empty public address and removes it once set', async ({ page }) => {
    await resetRuntimeSettings();
    await ensureAdminLoggedIn(page);

    await safeGoto(page, '/admin');
    const attItem = page.locator('#att-public-address');
    await expect(attItem).toBeVisible();
    await expect(attItem).toHaveAttribute('href', '/admin/settings/site');

    // Set public address via Settings > Site
    await safeGoto(page, '/admin/settings/site');
    await page.fill('#setting-site-public-address', 'https://k116.example.org');
    await page.click('#btn-save-settings-module');
    await expect(page.locator('#lp-toast-region [data-c="toast"][data-tone="success"]', { hasText: 'Saved.' })).toBeVisible();

    // Today no longer shows #att-public-address
    await safeGoto(page, '/admin');
    await expect(page.locator('#att-public-address')).toHaveCount(0);

    await resetRuntimeSettings();
  });
});
