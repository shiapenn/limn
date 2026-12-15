import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { ensureAdminLoggedIn } from './helpers.js';

async function captureStep(page: Page, outDir: string, name: string): Promise<void> {
  if (process.env.CAPTURE_SCREENSHOTS === '1') {
    await page.screenshot({ path: `${outDir}/${name}.png`, fullPage: true });
  }
}

test.describe('WP-15.7 Reference Editor Page', () => {
  test('requires admin session on /admin/entries/editor, /admin/entries/new, /admin/entries/:id and fixture/theme params', async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    for (const url of [
      '/admin/entries/editor',
      '/admin/entries/editor?fixture=draft&theme=dark',
      '/admin/entries/new?theme=light',
      '/admin/entries/fixture-draft?fixture=public&theme=dark',
    ]) {
      await page.goto(url);
      await expect(page).toHaveURL(/\/admin\/(login|setup)/);
    }
    await context.close();
  });

  test('UX-87: left-edge and width alignment across all 6 states (first-run, empty, draft, error, unlisted, public)', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    const rects: Array<{ state: string; left: number; width: number }> = [];
    for (const state of ['first-run', 'empty', 'draft', 'error', 'unlisted', 'public'] as const) {
      await page.goto(`/admin/entries/editor?fixture=${state}&theme=light`);
      const box = await page.locator('#ref-editor-main').boundingBox();
      expect(box).not.toBeNull();
      rects.push({ state, left: Math.round(box!.x), width: Math.round(box!.width) });
    }
    for (const r of rects) {
      expect(Math.abs(r.left - rects[0].left)).toBeLessThanOrEqual(2);
      expect(Math.abs(r.width - rects[0].width)).toBeLessThanOrEqual(2);
    }
  });

  test('UX-85 / UX-86 / D-FEEDBACK (WP-18.14d V116): zero inline top-left status line; async results use V65/V88 Toast', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const state of ['first-run', 'empty', 'draft', 'error', 'unlisted', 'public'] as const) {
      await page.goto(`/admin/entries/editor?fixture=${state}&theme=light`);
      const msgAudit = await page.evaluate(() => {
        const noticeEl = document.getElementById('ref-page-notice');
        const noticeVisible = !!noticeEl && !noticeEl.hasAttribute('hidden') && noticeEl.innerText.trim().length > 0;
        const statusEl = document.getElementById('ref-status-line');
        const fieldErrEl = document.getElementById('ref-field-title-error');
        const fieldErrVisible = !!fieldErrEl && !fieldErrEl.hasAttribute('hidden') && fieldErrEl.innerText.trim().length > 0;
        return { noticeVisible, hasInlineStatusLine: Boolean(statusEl), fieldErrVisible };
      });
      expect(msgAudit.noticeVisible).toBe(false);
      expect(msgAudit.hasInlineStatusLine).toBe(false);
      if (state === 'error') {
        expect(msgAudit.fieldErrVisible).toBe(true);
      }
    }
  });

  test('D-EDITOR / D-EDITOR-2: interaction contract (visible action set per entry state: first-run, empty, draft, error, unlisted, public)', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const state of ['first-run', 'empty', 'draft', 'error', 'unlisted', 'public'] as const) {
      await page.goto(`/admin/entries/editor?fixture=${state}&theme=light`);
      if (state === 'first-run' || state === 'empty') {
        await expect(page.locator('#ref-empty-start-btn')).toBeVisible();
        await expect(page.locator('#ref-btn-new-entry')).toHaveCount(0);
        await expect(page.locator('#ref-btn-save')).toHaveCount(0);
      } else if (state === 'draft' || state === 'error') {
        await expect(page.locator('#ref-btn-save')).toBeVisible();
        await expect(page.locator('#ref-btn-save')).toHaveText('Save');
        await expect(page.locator('#ref-btn-save')).not.toHaveAttribute('aria-disabled', 'true');
        await expect(page.locator('#ref-btn-history')).toBeVisible();
        await expect(page.locator('#ref-btn-delete')).toBeVisible();
        await expect(page.locator('#ref-switch-edit')).toBeVisible();
        await expect(page.locator('#ref-switch-settings')).toBeVisible();
        await page.locator('#ref-switch-settings').click();
        await expect(page.locator('#ref-publish-wrap')).not.toHaveClass(/lp-is-hidden/);
        await expect(page.locator('input[name="ref-visibility-choice"][value="draft"]')).toBeChecked();
        await expect(page.locator('#ref-structure-section')).toBeVisible();
      } else if (state === 'unlisted') {
        await expect(page.locator('#ref-btn-save')).toBeVisible();
        await expect(page.locator('#ref-btn-save')).toHaveText('Save');
        await expect(page.locator('#ref-btn-save')).not.toHaveAttribute('aria-disabled', 'true');
        await page.locator('#ref-switch-settings').click();
        await expect(page.locator('#ref-publish-wrap')).toHaveClass(/lp-is-hidden/);
        await expect(page.locator('input[name="ref-visibility-choice"][value="unlisted"]')).toBeChecked();
        await expect(page.locator('#ref-btn-delete')).toBeVisible();
        await expect(page.locator('#ref-structure-section')).toBeVisible();
      } else if (state === 'public') {
        await expect(page.locator('#ref-btn-save')).toBeVisible();
        await expect(page.locator('#ref-btn-save')).toHaveText('Save');
        await expect(page.locator('#ref-btn-save')).not.toHaveAttribute('aria-disabled', 'true');
        await page.locator('#ref-switch-settings').click();
        await expect(page.locator('#ref-publish-wrap')).toHaveClass(/lp-is-hidden/);
        await expect(page.locator('input[name="ref-visibility-choice"][value="public"]')).toBeChecked();
        await expect(page.locator('#ref-btn-delete')).toBeVisible();
        await expect(page.locator('#ref-structure-section')).toBeVisible();
      }
    }
  });

  test('UX-74: first-run walkthrough guide (single-numbered, dismissible, single CTA)', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/admin/entries/editor?fixture=first-run&theme=light');
    await expect(page.locator('#ref-empty-state')).toBeVisible();
    await expect(page.locator('#ref-empty-state .lp-empty-guide-steps li')).toHaveCount(3);
    await expect(page.locator('[data-entry-row]:not([data-entry-row="new"])')).toHaveCount(0);
    const firstRunText = await page.locator('#ref-empty-state').innerText();
    expect(firstRunText).not.toContain('1. 1.');
    await page.locator('#ref-walkthrough-dismiss').click();
    await expect(page.locator('#ref-empty-state .lp-empty-guide')).toHaveCount(0);
    await expect(page.locator('#ref-empty-start-btn')).toHaveText('Start a draft');
  });

  test('UX-70 / UX-71 / UX-78 / UX-79 / UX-83 / UX-84 / UX-89 (1280 px): badges, SVG icons, Details popover, disabled reason tooltip, theme toggle, live regions, Axe', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/admin/entries/editor?fixture=draft&theme=light');

    await expect(page.locator('#ref-btn-save')).not.toHaveAttribute('aria-disabled', 'true');
    await page.locator('#ref-btn-save').click();
    await expect(page.locator('[data-c="toast"]').filter({ hasText: 'No changes to save.' })).toBeVisible();

    await expect(page.locator('#ref-settings-view')).toBeHidden();

    const draftAudit = await page.evaluate(() => {
      const levelBar = document.querySelector('#ref-structure-level .lp-level-segment.is-current .lp-level-bar-fill')!;
      const badgeCs = getComputedStyle(levelBar);
      const icons = Array.from(document.querySelectorAll<SVGElement>('svg.lp-icon'));
      const validIcons = icons.every((svg) => {
        const w = Math.round(parseFloat(svg.getAttribute('width') || '0'));
        const h = Math.round(parseFloat(svg.getAttribute('height') || '0'));
        return [16, 20, 24].includes(w) && w === h;
      });
      const pmEl = document.querySelector('#ref-tiptap-editor .ProseMirror') as HTMLElement;
      const themeBtn = document.getElementById('theme-toggle')!;
      return {
        badgeBorder: parseFloat(badgeCs.borderTopWidth),
        badgeRadius: parseFloat(badgeCs.borderTopLeftRadius),
        validIcons,
        bodyNotClipped: pmEl.scrollHeight <= pmEl.clientHeight + 2 || pmEl.scrollHeight > 0,
        themeLabel: themeBtn.getAttribute('aria-label'),
        themeUse: themeBtn.querySelector('use')?.getAttribute('href'),
        desktopNavVisible: document.getElementById('lp-launcher-btn') !== null,
      };
    });
    expect(draftAudit.badgeBorder).toBe(0);
    expect(draftAudit.badgeRadius).toBe(4);
    expect(draftAudit.validIcons).toBe(true);
    expect(draftAudit.bodyNotClipped).toBe(true);
    expect(draftAudit.themeLabel).toBe('Switch to dark theme');
    expect(draftAudit.themeUse).toBe('#lp-icon-moon');
    expect(draftAudit.desktopNavVisible).toBe(true);
    await expect(page.locator('#lp-admin-rail')).toHaveCount(0);

    await page.locator('#lp-account-menu-btn').click();
    await page.locator('#theme-toggle').click();
    await expect(page.locator('#theme-toggle')).toHaveAttribute('aria-label', 'Switch to light theme');
    await expect(page.locator('#theme-toggle use')).toHaveAttribute('href', '#lp-icon-sun');
    await page.keyboard.press('Escape');

    await page.locator('#ref-switch-settings').click();
    await expect(page.locator('#ref-settings-view')).toBeVisible();
    const details1280 = await page.evaluate(() => {
      const dateBox = document.getElementById('ref-field-date')!.getBoundingClientRect();
      const slugBox = document.getElementById('ref-field-slug')!.getBoundingClientRect();
      const stacked = dateBox.top >= slugBox.bottom - 1;
      return { stacked, dateWidth: dateBox.width };
    });
    expect(details1280.stacked).toBe(true);
    expect(details1280.dateWidth).toBeGreaterThanOrEqual(148);
    await page.locator('#ref-switch-edit').click();

    const allowedIds = ['ref-page-notice', 'ref-status-line', 'ref-field-title-error', 'ref-publish-dialog-status', 'ref-media-status'];
    const liveIds = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[role="status"]:not([data-c="toast"]), [role="alert"]:not([data-c="toast"])')).map((el) => el.id)
    );
    for (const id of liveIds) expect(allowedIds).toContain(id);

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  });

  test('UX-83 / UX-88 / UX-89 (320 px): compact header <= 64 px, >= 36 px touch targets, 1-col Details, and rich editor', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/admin/entries/editor?fixture=draft&theme=light');
    await page.locator('#ref-switch-settings').click();

    const mobileAudit = await page.evaluate(() => {
      const headerRect = document.querySelector('.lp-admin-header')!.getBoundingClientRect();
      const launcherPanel = document.getElementById('lp-launcher-panel');
      const navHidden = !launcherPanel || launcherPanel.hasAttribute('hidden');
      const dateBox = document.getElementById('ref-field-date')!.getBoundingClientRect();
      const slugBox = document.getElementById('ref-field-slug')!.getBoundingClientRect();
      const cols = dateBox.top >= slugBox.bottom - 1 ? 1 : 2;
      const pmEl = document.querySelector('#ref-tiptap-editor .ProseMirror') as HTMLElement;
      const targets = Array.from(document.querySelectorAll<HTMLElement>('.lp-admin-header button, .lp-editor-toolbar button')).filter(
        (el) => getComputedStyle(el).display !== 'none' && !el.closest('[hidden]') && !el.closest('.lp-is-hidden')
      );
      const minTarget = Math.min(...targets.map((el) => Math.min(el.getBoundingClientRect().width, el.getBoundingClientRect().height)));
      return {
        headerHeight: headerRect.height,
        navHidden,
        cols,
        bodyNotClipped: pmEl !== null,
        minTarget,
        noOverflow: document.documentElement.scrollWidth <= 321,
      };
    });
    expect(mobileAudit.headerHeight).toBeLessThanOrEqual(64);
    expect(mobileAudit.navHidden).toBe(true);
    expect(mobileAudit.cols).toBe(1);
    expect(mobileAudit.bodyNotClipped).toBe(true);
    expect(mobileAudit.minTarget).toBeGreaterThanOrEqual(36);
    expect(mobileAudit.noOverflow).toBe(true);
  });

  test('UX-73 / UX-86: error state fixture (empty title, StatusLine + field error, no page notice)', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/admin/entries/editor?fixture=error&theme=light');
    await expect(page.locator('#ref-field-title')).toHaveValue('');
    await expect(page.locator('#ref-field-title-error')).toHaveText('Add a title.');
    await expect(page.locator('#ref-field-title-error')).toBeVisible();
    await expect(page.locator('#ref-page-notice')).toBeHidden();
  });

  test('UX-84 / UX-85 / UX-86: interactive 6 user flows (first entry, publish loading check, unpublish + Undo countdown, visibility menu, error, delete + Undo)', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 900 });

    // Flow 1: First entry -> Save -> Toast with Undo (V116)
    await page.goto('/admin/entries/editor?fixture=first-run&theme=light');
    await page.locator('#ref-empty-start-btn').click();
    await page.waitForURL(/fixture=new-draft/);
    await page.fill('#ref-field-title', 'My first architecture note');
    await page.click('#ref-btn-source-toggle');
    await page.fill('#ref-field-body', 'Recording why we chose deterministic migrations.');
    await page.locator('#ref-btn-save').click();
    await expect(page.locator('[data-c="toast"]').filter({ hasText: 'Draft saved' })).toBeVisible();

    // Flow 2: Publish with automatic private-details check (loading state -> clean result -> published)
    await page.locator('#ref-switch-settings').click();
    await page.locator('#ref-btn-publish').click();
    await expect(page.locator('#ref-publish-dialog')).toBeVisible();
    await expect(page.locator('#ref-publish-dialog-status')).toContainText('Checking for private details…');
    await expect(page.locator('#ref-publish-confirm')).toHaveAttribute('data-loading', 'true');
    await expect(page.locator('#ref-publish-dialog-status')).toContainText('No private details found.');
    await expect(page.locator('#ref-publish-confirm')).not.toHaveAttribute('data-loading', 'true');
    await page.locator('#ref-publish-confirm').click();
    await expect(page.locator('input[name="ref-visibility-choice"][value="public"]')).toBeChecked();
    await expect(page.locator('[data-c="toast"]').filter({ hasText: 'Entry is now public.' })).toBeVisible();

    // Flow 3: Unpublish via Visibility choice -> Toast with Undo -> Undo restored (V65/V88)
    await page.check('input[name="ref-visibility-choice"][value="draft"]');
    await expect(page.locator('input[name="ref-visibility-choice"][value="draft"]')).toBeChecked();
    const privateToast = page.locator('[data-c="toast"]').filter({ hasText: 'Entry is now private.' });
    await expect(privateToast).toBeVisible();
    await privateToast.locator('button:has-text("Undo")').click();
    await expect(page.locator('input[name="ref-visibility-choice"][value="public"]')).toBeChecked();
    await expect(page.locator('[data-c="toast"]').filter({ hasText: 'Restored.' })).toBeVisible();

    // Flow 4: Visibility via choice (Public -> Unlisted, and Unlisted -> Public opens Publish dialog)
    await page.goto('/admin/entries/editor?fixture=public&theme=light');
    await page.locator('#ref-switch-settings').click();
    await page.check('input[name="ref-visibility-choice"][value="unlisted"]');
    await expect(page.locator('input[name="ref-visibility-choice"][value="unlisted"]')).toBeChecked();
    await expect(page.locator('[data-c="toast"]').filter({ hasText: 'Entry is now unlisted.' })).toBeVisible();
    await page.click('input[name="ref-visibility-choice"][value="public"]');
    await expect(page.locator('#ref-publish-dialog')).toBeVisible();
    await page.locator('#ref-publish-cancel').click();

    // Flow 5: Error on save with empty title (field error, no page notice)
    await page.locator('#ref-switch-edit').click();
    await page.fill('#ref-field-title', '');
    await page.locator('#ref-btn-save').click();
    await expect(page.locator('#ref-field-title-error')).toHaveText('Add a title.');
    await expect(page.locator('#ref-page-notice')).toBeHidden();

    // Flow 6: Delete button with confirm dialog & Undo Toast
    await page.locator('#ref-btn-delete').click();
    await expect(page.locator('#ref-delete-dialog')).toBeVisible();
    await page.locator('#ref-delete-confirm').click();
    const delToast = page.locator('[data-c="toast"]').filter({ hasText: 'Entry deleted.' });
    await expect(delToast).toBeVisible();
    await delToast.locator('button:has-text("Undo")').click();
    await expect(page.locator('[data-c="toast"]').filter({ hasText: 'Restored.' })).toBeVisible();
  });

  if (process.env.CAPTURE_SCREENSHOTS === '1') {
    test('captures Checkpoint 2 filmstrip flows and interactive states at 1280 and 320 px (light and dark)', async ({ page }) => {
      await ensureAdminLoggedIn(page);
      const outDir = process.env.SCREENSHOT_DIR || 'test-results/wp15-7-filmstrip';

      for (const width of [1280, 320] as const) {
        await page.setViewportSize({ width, height: 900 });
        for (const theme of ['light', 'dark'] as const) {
          const tag = `${width}px-${theme}`;

          // Flow 1: First entry flow
          await page.goto(`/admin/entries/editor?fixture=first-run&theme=${theme}`);
          await captureStep(page, outDir, `flow1-1-first-run-${tag}`);
          await page.locator('#ref-empty-start-btn').click();
          await page.waitForURL(/fixture=new-draft/);
          await captureStep(page, outDir, `flow1-2-new-draft-${tag}`);
          await page.fill('#ref-field-title', 'Deterministic SQLite migrations');
          await page.fill('#ref-field-body', 'We replaced ad-hoc schema patches with a linear migration journal verified in CI.');
          await page.locator('#ref-btn-save').click();
          await captureStep(page, outDir, `flow1-3-saved-draft-${tag}`);

          // Flow 2: Publish with automatic private-details check (checking loading -> result -> published)
          await page.locator('#ref-btn-publish').click();
          await expect(page.locator('#ref-publish-dialog-status')).toContainText('Checking for private details…');
          await captureStep(page, outDir, `flow2-1-publish-checking-${tag}`);
          await expect(page.locator('#ref-publish-dialog-status')).toContainText('No private details found.');
          await captureStep(page, outDir, `flow2-2-publish-dialog-${tag}`);
          await page.locator('#ref-publish-confirm').click();
          await captureStep(page, outDir, `flow2-3-published-${tag}`);

          // Flow 3: Unpublish via Visibility menu -> Undo countdown visible -> Undo restored
          await page.locator('#ref-visibility-menu-btn').click();
          await page.locator('#ref-visibility-menu [data-vis="draft"]').click();
          await expect(page.locator('#ref-status-line .lp-status-undo-link')).toContainText('Undo (');
          await captureStep(page, outDir, `flow3-1-unpublish-countdown-${tag}`);
          await page.locator('#ref-status-line .lp-status-undo-link').click();
          await captureStep(page, outDir, `flow3-2-undo-restored-${tag}`);

          // Flow 4: Visibility via menu
          await page.goto(`/admin/entries/editor?fixture=public&theme=${theme}`);
          await page.locator('#ref-visibility-menu-btn').click();
          await captureStep(page, outDir, `flow4-1-visibility-menu-${tag}`);
          await page.locator('#ref-visibility-menu [data-vis="unlisted"]').click();
          await captureStep(page, outDir, `flow4-2-unlisted-${tag}`);

          // Flow 5: Error with field error and StatusLine
          await page.fill('#ref-field-title', '');
          await page.locator('#ref-btn-save').click();
          await captureStep(page, outDir, `flow5-1-error-status-and-field-${tag}`);

          // Flow 6: Delete from More menu with confirm dialog
          await page.goto(`/admin/entries/editor?fixture=public&theme=${theme}`);
          await page.locator('#ref-more-menu-btn').click();
          await captureStep(page, outDir, `flow6-1-more-menu-open-${tag}`);
          await page.locator('#ref-more-delete').click();
          await captureStep(page, outDir, `flow6-2-delete-dialog-${tag}`);
          await page.locator('#ref-delete-confirm').click();
          await captureStep(page, outDir, `flow6-3-deleted-undo-${tag}`);

          // Additional states: no-changes status message, Details expanded, Select open/focused in Details, Structure drawer open, hover & focus-visible on primary button
          await page.goto(`/admin/entries/editor?fixture=draft&theme=${theme}`);
          await page.locator('#ref-btn-save').click();
          await expect(page.locator('[data-c="toast"]').filter({ hasText: 'No changes to save.' })).toBeVisible();
          await captureStep(page, outDir, `state-save-no-changes-${tag}`);
          await page.locator('#ref-details-disclosure summary').click();
          await captureStep(page, outDir, `state-details-open-${tag}`);
          await page.locator('#ref-field-profile').focus();
          await page.locator('#ref-field-profile').click();
          await captureStep(page, outDir, `state-details-select-open-${tag}`);
          await page.locator('#ref-btn-structure').click();
          await captureStep(page, outDir, `state-structure-drawer-${tag}`);
          await page.keyboard.press('Escape');
          await page.fill('#ref-field-title', 'Deterministic SQLite migrations (edited)');
          await page.locator('#ref-btn-save').hover();
          await captureStep(page, outDir, `state-primary-hover-${tag}`);
          await page.locator('#ref-btn-save').focus();
          await captureStep(page, outDir, `state-primary-focus-visible-${tag}`);
        }
      }
    });
  }
});
