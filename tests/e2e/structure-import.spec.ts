import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn } from './helpers.js';

test.describe.serial('WP-4.1: Structure Review Loop, Import Triage, and Visitor Ask States', () => {
  test('1. Structure section (level, facets, spans, claims, evidence) in Reference Editor Settings view (D-EDITOR-4)', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.goto('/admin/entries/editor?fixture=draft');

    // Open Settings view from editor header
    await page.click('#ref-switch-settings');
    const structureSection = page.locator('#ref-structure-section');
    await expect(structureSection).toBeVisible();

    // Verify Structure level steps and all 4 subsections exist
    await expect(page.locator('#ref-structure-level')).toBeVisible();
    await expect(page.locator('#ref-structure-level')).toContainText('Tagged');
    await expect(page.locator('#ref-facets-list')).toBeAttached();
    await expect(page.locator('#ref-spans-list')).toBeAttached();
    await expect(page.locator('#ref-claims-list')).toBeAttached();
    await expect(page.locator('#ref-evidence-list')).toBeAttached();
    await expect(page.locator('#ref-btn-add-facet')).toBeVisible();
    await page.click('#ref-btn-open-claim');
    await expect(page.locator('#ref-btn-add-claim')).toBeVisible();
    await page.click('#ref-btn-open-evidence');
    await expect(page.locator('#ref-btn-add-evidence')).toBeVisible();
  });

  test('2. Files-only batch Import workflow (D2: Upload files -> Settings -> Done)', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.goto('/admin/import');
    await expect(page.locator('h1')).toContainText('Import');

    // Step 1: Upload files (no paste box, 1 file = 1 entry)
    await expect(page.locator('#import-step-add')).toBeVisible();
    await expect(page.locator('#import-paste-area')).toHaveCount(0);
    await page.setInputFiles('#import-files-input', [
      {
        name: 'zero-downtime.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from('# Zero-Downtime Migration\n\nEliminated lock contention.', 'utf8'),
      },
      {
        name: 'edge-analytics.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from('# Edge Analytics\n\nStreaming telemetry.', 'utf8'),
      },
    ]);
    await expect(page.locator('#import-files-list [data-c="Item"]')).toHaveCount(2);

    // Proceed to Settings -> Step 2
    await page.click('#btn-import-settings');
    await expect(page.locator('#import-step-settings')).toBeVisible();
    await expect(page.locator('#import-settings-files-list [data-c="Item"]')).toHaveCount(2);

    // Apply batch settings and commit
    await page.selectOption('#import-field-profile', 'case-study');
    await page.click('#btn-commit-batch');
    const doneStep = page.locator('#import-step-done');
    await expect(doneStep).toBeVisible();
    await expect(doneStep).toContainText('Imported 2 entries as private drafts.');
  });

  test('3. Visitor Ask states, scope chips, and accessibility mechanics (20261020-CP-04, UX-10, UX-15)', async ({ page }) => {
    // Check Skip Link on public page
    await page.goto('/?ask=1');
    const skipLink = page.locator('a.skip-link');
    await expect(skipLink).toBeAttached();
    expect(await skipLink.getAttribute('href')).toBe('#main-content');

    // Check Home page has valid h1
    await page.goto('/home');
    const homeH1 = page.locator('main h1');
    await expect(homeH1).toBeAttached();

    // Check Ask panel on an entry page shows entry scope control (V100)
    await page.goto('/work/redis-distributed-locks-2021?ask=1');
    await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'true');
    await expect(page.locator('#pub-ask-scope-entry')).toBeVisible();
    await expect(page.locator('#pub-ask-scope-entry')).toHaveAttribute('aria-pressed', 'true');

    // Ask a question and check live region output
    await page.fill('#pub-ask-panel-q', 'What did you use to replace Redis?');
    await page.click('#pub-ask-panel-submit');

    const liveRegion = page.locator('#pub-ask-thread');
    await expect(liveRegion).toBeVisible();
    await expect(liveRegion).not.toContainText('Origin unreachable');
  });
});
