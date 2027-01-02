import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn } from './helpers.js';

test.describe('R10-04 (D2): Entries list simplification, recency sort & files-only batch Import', () => {
  test('Entries New entry dropdown has only Add and Import with clean divider, no standalone Import button or nav item', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/admin/entries', { waitUntil: 'networkidle' });

    // Standalone Import nav item is removed from admin launcher
    await page.click('#lp-launcher-btn');
    const launcher = page.locator('#lp-launcher-panel');
    await expect(launcher).toBeVisible();
    await expect(launcher.locator('a[href="/admin/entries"]')).toBeVisible();
    await expect(launcher.locator('a[href="/admin/entries/import"]')).toHaveCount(0);
    await page.keyboard.press('Escape');

    // New entry dropdown has ONLY Add and Import separated by a clean zero-radius hr divider
    const newBtn = page.locator('#btn-entries-new');
    await expect(newBtn).toBeVisible();
    await newBtn.click();
    const menu = page.locator('#entries-new-menu');
    await expect(menu).toBeVisible();

    const items = menu.locator('[role="menuitem"]');
    await expect(items).toHaveCount(2);
    expect((await items.allInnerTexts()).map((s) => s.trim())).toEqual(['Add', 'Import']);
    await expect(menu.locator('#btn-entries-add')).toHaveAttribute('href', '/admin/entries/new');
    await expect(menu.locator('#btn-entries-import')).toHaveAttribute('href', '/admin/entries/import');
    await expect(menu.locator('a[href*="?type="]')).toHaveCount(0);
    await expect(menu.locator('.lp-menu-item-separated')).toHaveCount(0);

    const sep = menu.locator('hr.lp-menu-separator[role="separator"]');
    await expect(sep).toHaveCount(1);
    const sepRadius = await sep.evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
    expect(sepRadius).toBe('0px');

    // Empty state has NO standalone "Import existing material" button
    await page.keyboard.press('Escape');
    await page.fill('#entries-search', '__r10_04_no_match_999__');
    await page.press('#entries-search', 'Enter');
    await expect(page.locator('#entries-empty-state')).toBeVisible();
    await expect(page.locator('#btn-entries-empty-import')).toHaveCount(0);
    expect(await page.locator('main').innerText()).not.toContain('Import existing material');

    // Clicking Add goes directly to /admin/entries/new with no type pre-selection step
    await page.click('#btn-entries-new');
    await page.click('#btn-entries-add');
    await page.waitForURL(/\/admin\/entries\/new$/);
    await expect(page.locator('#ref-field-title')).toBeVisible();
  });

  test('Entries list sorts by most recently edited (updated_at / latest edit DESC) by default', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    const suffix = Date.now().toString(36);

    // 1. Create older entry via real editor UI
    await page.goto('/admin/entries/new', { waitUntil: 'networkidle' });
    await page.fill('#ref-field-title', `R10 Older ${suffix}`);
    await page.locator('#ref-tiptap-editor .ProseMirror').click();
    await page.keyboard.type('Original older body.');
    await page.click('#ref-btn-save');
    await page.waitForURL(/\/admin\/entries\/(?!new)[^/?#]+/, { timeout: 10000 });
    const olderId = page.url().split('/admin/entries/')[1].split(/[?#]/)[0];

    await page.waitForTimeout(50);

    // 2. Create newer entry via real editor UI
    await page.goto('/admin/entries/new', { waitUntil: 'networkidle' });
    await page.fill('#ref-field-title', `R10 Newer ${suffix}`);
    await page.locator('#ref-tiptap-editor .ProseMirror').click();
    await page.keyboard.type('Original newer body.');
    await page.click('#ref-btn-save');
    await page.waitForURL(/\/admin\/entries\/(?!new)[^/?#]+/, { timeout: 10000 });
    const newerId = page.url().split('/admin/entries/')[1].split(/[?#]/)[0];

    // Confirm newer entry is currently above older entry
    await page.goto('/admin/entries', { waitUntil: 'networkidle' });
    const beforeIds = await page.locator('#entries-list-region [data-entry-row]').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-entry-row'))
    );
    expect(beforeIds.indexOf(newerId)).toBeGreaterThanOrEqual(0);
    expect(beforeIds.indexOf(olderId)).toBeGreaterThan(beforeIds.indexOf(newerId));

    await page.waitForTimeout(50);

    // 3. Edit the older entry -> should now move to the top of the Entries list
    await page.goto(`/admin/entries/${encodeURIComponent(olderId)}`, { waitUntil: 'networkidle' });
    await page.locator('#ref-tiptap-editor .ProseMirror').click();
    await page.keyboard.press('Enter');
    await page.keyboard.type('Edited body making older entry the most recently edited.');
    await page.click('#ref-btn-save');
    await expect(page.locator('[data-c="toast"]').first()).toBeVisible();

    // Reload /admin/entries (SSR) and confirm edited older entry now comes before newer entry
    await page.goto('/admin/entries', { waitUntil: 'networkidle' });
    const afterIds = await page.locator('#entries-list-region [data-entry-row]').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-entry-row'))
    );
    const idxOlder = afterIds.indexOf(olderId);
    const idxNewer = afterIds.indexOf(newerId);
    expect(idxOlder).toBeGreaterThanOrEqual(0);
    expect(idxNewer).toBeGreaterThan(idxOlder);
  });

  test('Files-only batch Import: drag-and-drop & file picker, 1 file = 1 entry (preserves ---), Step 2 Settings applies batch fields', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/admin/entries', { waitUntil: 'networkidle' });

    // Reach Import via New entry -> Import
    await page.click('#btn-entries-new');
    await page.click('#btn-entries-import');
    await page.waitForURL(/\/admin\/entries\/import$/);

    // Step 1: NO paste textarea, dropzone + multi-file picker present
    await expect(page.locator('#import-stepper')).toContainText('Step 1 of 2 · Upload files');
    await expect(page.locator('#import-paste-area')).toHaveCount(0);
    await expect(page.locator('#import-dropzone')).toBeVisible();
    await expect(page.locator('#import-files-input')).toHaveAttribute('multiple', '');

    const suffix = Date.now().toString(36);
    const mdWithMultipleRules = [
      `# Multi Rule Doc ${suffix}`,
      '',
      'Part one before first rule.',
      '',
      '---',
      '',
      '## Part Two',
      '',
      'Middle section between rules.',
      '',
      '---',
      '',
      '## Part Three',
      '',
      'Final section after second rule.',
    ].join('\n');

    // Upload 2 files via file picker
    await page.setInputFiles('#import-files-input', [
      {
        name: `multi-rule-${suffix}.md`,
        mimeType: 'text/markdown',
        buffer: Buffer.from(mdWithMultipleRules, 'utf8'),
      },
      {
        name: `second-file-${suffix}.md`,
        mimeType: 'text/markdown',
        buffer: Buffer.from(`# Second Batch Doc ${suffix}\n\nPlain body for second file.`, 'utf8'),
      },
    ]);

    await expect(page.locator('#import-files-list [data-import-file]')).toHaveCount(2);

    // Drag-and-drop a 3rd file onto #import-dropzone
    await page.evaluate((sfx) => {
      const dropzone = document.getElementById('import-dropzone')!;
      const dt = new DataTransfer();
      dt.items.add(
        new File([`# Dropped File ${sfx}\n\nDropped via drag and drop.`], `dropped-${sfx}.md`, {
          type: 'text/markdown',
        })
      );
      dropzone.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      dropzone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, suffix);

    await expect(page.locator('#import-files-list [data-import-file]')).toHaveCount(3);

    // Remove the dropped file before continuing -> 2 files remain
    await page.locator('#import-files-list [data-remove-file]').nth(2).click();
    await expect(page.locator('#import-files-list [data-import-file]')).toHaveCount(2);

    // Advance to Step 2: Settings
    await page.click('#btn-import-settings');
    await expect(page.locator('#import-step-settings')).toBeVisible();
    await expect(page.locator('#import-stepper')).toContainText('Step 2 of 2 · Settings');
    expect(page.url()).toContain('/admin/entries/import?step=settings');

    // Step 2 drops "items", "Include", "Leave out", "Change type"
    const step2Text = await page.locator('#import-step-settings').innerText();
    expect(step2Text).not.toMatch(/\bitems\b/i);
    expect(step2Text).not.toMatch(/\bInclude\b/);
    expect(step2Text).not.toMatch(/Leave out/i);
    expect(step2Text).not.toMatch(/Change type/i);

    // Apply Entry Settings in batch
    await page.locator('label[for="import-vis-unlisted"]').click();
    await page.selectOption('#import-field-profile', 'decision-record');
    await page.fill('#import-field-date', '2026-09-15');
    await page.selectOption('#import-field-temporal', 'exact');
    await page.fill('#import-field-tags', `r10-d2-${suffix}, architecture`);

    await page.click('#btn-commit-batch');
    await expect(page.locator('#import-step-done')).toBeVisible();
    await expect(page.locator('#import-done-summary')).toContainText('Imported 2 entries as unlisted.');

    // Verify both entries in API: 1 file = 1 entry, --- intact, batch Settings applied
    const verified = await page.evaluate(async (sfx) => {
      const res = await fetch('/api/entries?visibility=all&limit=50', { credentials: 'same-origin' });
      const data = await res.json();
      const matched = (data.entries || []).filter((e: any) => String(e.title || '').includes(sfx));
      return matched;
    }, suffix);

    expect(verified).toHaveLength(2);
    const multiRuleEntry = verified.find((e: any) => e.title === `Multi Rule Doc ${suffix}`);
    const secondEntry = verified.find((e: any) => e.title === `Second Batch Doc ${suffix}`);
    expect(multiRuleEntry).toBeTruthy();
    expect(secondEntry).toBeTruthy();

    for (const entry of [multiRuleEntry, secondEntry]) {
      expect(entry.visibility).toBe('unlisted');
      expect(entry.profile).toBe('decision-record');
      expect(entry.revision.temporal_level).toBe('exact');
      expect(String(entry.revision.valid_from)).toContain('2026-09-15');
      const facetValues = (entry.facets || []).map((f: any) => f.value).sort();
      expect(facetValues).toEqual(['architecture', `r10-d2-${suffix}`].sort());
    }

    // Verify BOTH --- horizontal rules are preserved intact inside the single imported entry
    const ruleMatches = String(multiRuleEntry.revision.body_md).match(/^---$/gm) || [];
    expect(ruleMatches).toHaveLength(2);
    expect(multiRuleEntry.revision.body_md).toContain('Final section after second rule.');
  });
});
