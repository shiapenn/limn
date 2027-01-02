import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ensureAdminLoggedIn, resetRuntimeSettings, safeGoto } from './helpers.js';
import {
  navigateToManifestEntry,
  seedManifestFixtures,
  WP17_MANIFEST,
} from './wp17-manifest.js';
import { PUBLIC_STATES } from './public-states-manifest.js';

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');

test.describe('WP-18.13d Design-System Carry-Over Checks (K90-K100, I12-I13)', () => {
  test.afterAll(async () => {
    await resetRuntimeSettings();
  });

  test('K90 & K91: Choice has no server-baked .is-selected, radio/checkbox toggle independently, and initial checked counts match spec defaults', async ({ page }) => {
    await resetRuntimeSettings();
    await ensureAdminLoggedIn(page);

    // 1. Server HTML check: no .lp-choice has class is-selected on /admin/setup or /admin/calibration
    for (const path of ['/admin/setup', '/admin/calibration']) {
      const res = await page.request.get(path);
      expect(res.status()).toBe(200);
      const html = await res.text();
      const bakedMatches = html.match(/class="[^"]*\blp-choice\b[^"]*\bis-selected\b[^"]*"/g) ?? [];
      expect(bakedMatches, `[K90] server HTML on ${path} must not bake .is-selected on .lp-choice`).toEqual([]);
    }

    // 2. K91 initial checked counts: Setup Step 2 Hosting = 1 (recommended)
    await safeGoto(page, '/admin/setup?step=2');
    await page.locator('#wizard-step-2:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    const hostingInputs = page.locator('#wizard-step-2 input[name="hosting-preset"]');
    const hostingCount = await hostingInputs.count();
    expect(hostingCount).toBeGreaterThanOrEqual(2);
    await expect(page.locator('#wizard-step-2 input[name="hosting-preset"]:checked')).toHaveCount(1);

    // K90 single-select radio click every option -> exactly 1 :checked + visual indicator matches
    for (let i = 0; i < hostingCount; i++) {
      const label = page.locator('#wizard-step-2 .lp-choice').nth(i);
      await label.click();
      await expect(page.locator('#wizard-step-2 input[name="hosting-preset"]:checked')).toHaveCount(1);
      await expect(hostingInputs.nth(i)).toBeChecked();
      // Visual check: checked card border differs from unchecked card border
      const styles = await page.locator('#wizard-step-2 .lp-choice').evaluateAll((els) =>
        els.map((el) => {
          const inp = el.querySelector('input') as HTMLInputElement | null;
          const cs = getComputedStyle(el);
          return { checked: !!inp?.checked, border: cs.borderColor, bg: cs.backgroundColor, hasIsSelected: el.classList.contains('is-selected') };
        })
      );
      expect(styles.every((s) => !s.hasIsSelected)).toBe(true);
      const checkedStyle = styles.find((s) => s.checked)!;
      const uncheckedStyle = styles.find((s) => !s.checked)!;
      expect(checkedStyle.border !== uncheckedStyle.border || checkedStyle.bg !== uncheckedStyle.bg).toBe(true);
    }

    // 3. K91 Setup Step 3 Providers = 0 preselected; Continue records "Not set"
    await safeGoto(page, '/admin/setup?step=3');
    await page.locator('#wizard-step-3:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await expect(page.locator('#wizard-step-3 input[name="provider"]:checked')).toHaveCount(0);
    await page.locator('#wizard-step-3 .btn-nav-step[data-target="4"]').click();
    await page.locator('#wizard-step-4:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await expect(page.locator('#setup-provider-status')).toHaveText('Not set');

    // 4. K91 Setup Step 6 Theme = 0 preselected; Continue records "Not set"
    await safeGoto(page, '/admin/setup?step=6');
    await page.locator('#wizard-step-6:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await expect(page.locator('#wizard-step-6 input[name="theme-preset"]:checked')).toHaveCount(0);
    // Click every Theme option -> single-select works via :has(:checked)
    const themeChoices = page.locator('#wizard-step-6 .lp-choice');
    const themeCount = await themeChoices.count();
    expect(themeCount).toBe(3);
    for (let i = 0; i < themeCount; i++) {
      await themeChoices.nth(i).click();
      await expect(page.locator('#wizard-step-6 input[name="theme-preset"]:checked')).toHaveCount(1);
      await expect(page.locator('#wizard-step-6 input[name="theme-preset"]').nth(i)).toBeChecked();
    }

    // Reset and verify Continue on Step 6 with nothing checked records "Not set"
    await resetRuntimeSettings();
    await safeGoto(page, '/admin/setup?step=6');
    await page.locator('#wizard-step-6:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await expect(page.locator('#wizard-step-6 input[name="theme-preset"]:checked')).toHaveCount(0);
    const patchPromise = page.waitForRequest((req) => req.url().includes('/api/settings/theme') && req.method() === 'PATCH');
    await page.locator('#btn-setup-finish-login').click();
    const patchReq = await patchPromise;
    expect(patchReq.postDataJSON()).toMatchObject({ preset: 'Not set' });

    // 5. K91 & K90 Calibration: 2 checked initially (topology_audit + scoped_constraint_mining); multi-select toggles independently including pre-checked
    await resetRuntimeSettings();
    await safeGoto(page, '/admin/calibration');
    await expect(page.locator('#cal-mech-suggest')).not.toBeChecked();
    await expect(page.locator('#cal-mech-routing')).not.toBeChecked();
    await expect(page.locator('#cal-mech-topology')).toBeChecked();
    await expect(page.locator('#cal-mech-scoped')).toBeChecked();

    // Toggle each checkbox independently (including pre-checked topology & scoped)
    for (const id of ['cal-mech-suggest', 'cal-mech-routing', 'cal-mech-topology', 'cal-mech-scoped']) {
      const before = await page.locator(`#${id}`).isChecked();
      await page.locator(`label[for="${id}"]`).click();
      expect(await page.locator(`#${id}`).isChecked()).toBe(!before);
      await page.locator(`label[for="${id}"]`).click();
      expect(await page.locator(`#${id}`).isChecked()).toBe(before);
    }
  });

  test('K92: Toast geometry (320 & 1280), stack max 3, de-dup, ARIA roles, timing, hover pause, reduced motion, and Undo callback', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await safeGoto(page, '/admin');

    // Desktop (>= 1024): bottom-right, offset 16px (S4), width <= 360px
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => {
      (window as any).__undoFired = false;
      (window as any).clearAllToasts();
      (window as any).showToast({
        message: 'Entry is now unlisted.',
        tone: 'neutral',
        actionLabel: 'Undo',
        onAction: () => {
          (window as any).__undoFired = true;
        },
      });
    });

    const toast = page.locator('[data-c="toast"]').first();
    await expect(toast).toBeVisible();
    await expect(toast).toHaveAttribute('role', 'status');
    await expect(toast).toHaveAttribute('aria-live', 'polite');

    const desktopGeom = await page.locator('#lp-toast-region').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return {
        rightGap: Math.round(window.innerWidth - r.right),
        bottomGap: Math.round(window.innerHeight - r.bottom),
        width: Math.round(r.width),
      };
    });
    expect(Math.abs(desktopGeom.rightGap - 24)).toBeLessThanOrEqual(2);
    expect(Math.abs(desktopGeom.bottomGap - 24)).toBeLessThanOrEqual(2);
    expect(desktopGeom.width).toBeLessThanOrEqual(360);

    // Undo callback works and dismisses toast
    await toast.locator('button:has-text("Undo")').click();
    expect(await page.evaluate(() => (window as any).__undoFired)).toBe(true);
    await expect(page.locator('[data-c="toast"]')).toHaveCount(0);

    // De-dup + stack max 3 + danger ARIA role="alert"
    await page.evaluate(() => {
      (window as any).clearAllToasts();
      (window as any).showToast({ message: 'Dup msg', tone: 'neutral' });
      (window as any).showToast({ message: 'Dup msg', tone: 'neutral' });
    });
    await expect(page.locator('[data-c="toast"]')).toHaveCount(1);

    await page.evaluate(() => {
      (window as any).showToast({ message: 'Second toast', tone: 'success' });
      (window as any).showToast({ message: 'Third toast', tone: 'danger' });
      (window as any).showToast({ message: 'Fourth toast evicts oldest', tone: 'neutral' });
    });
    await expect(page.locator('[data-c="toast"]')).toHaveCount(3);
    await expect(page.locator('[data-c="toast"][data-tone="danger"]')).toHaveAttribute('role', 'alert');
    await expect(page.locator('[data-c="toast"][data-tone="danger"]')).toHaveAttribute('aria-live', 'assertive');

    // Mobile (< 1024): top-centre below app bar (app-bar height + S2), width <= min(360, 320 - 2*S3 = 288)
    await page.setViewportSize({ width: 320, height: 640 });
    const mobileGeom = await page.locator('#lp-toast-region').evaluate((el) => {
      const r = el.getBoundingClientRect();
      const bar = document.querySelector<HTMLElement>('.lp-admin-header');
      const barH = bar ? Math.round(bar.getBoundingClientRect().height) : 48;
      return {
        topGap: Math.round(r.top),
        expectedTop: barH + 8,
        leftGap: Math.round(r.left),
        rightGap: Math.round(window.innerWidth - r.right),
        width: Math.round(r.width),
      };
    });
    expect(Math.abs(mobileGeom.topGap - mobileGeom.expectedTop)).toBeLessThanOrEqual(2);
    expect(Math.abs(mobileGeom.leftGap - mobileGeom.rightGap)).toBeLessThanOrEqual(2);
    expect(mobileGeom.width).toBeLessThanOrEqual(288);

    // Auto-dismiss paused on hover; danger persistent; reduced motion 0ms
    await page.evaluate(() => {
      (window as any).clearAllToasts();
      (window as any).showToast({ message: 'Fast auto-dismiss', tone: 'neutral', durationMs: 300 });
      (window as any).showToast({ message: 'Persistent danger', tone: 'danger', durationMs: 200 });
    });
    const fastToast = page.locator('[data-c="toast"][data-tone="neutral"]');
    await fastToast.hover();
    await page.waitForTimeout(450);
    // Still visible while hovered!
    await expect(fastToast).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(fastToast).toHaveCount(0, { timeout: 2000 });
    // Danger remains persistent
    await expect(page.locator('[data-c="toast"][data-tone="danger"]')).toBeVisible();

    // Reduced motion sets animation-duration to 0s (or global 0.01ms = 1e-05s)
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const animDur = await page.locator('[data-c="toast"][data-tone="danger"]').evaluate((el) => getComputedStyle(el).animationDuration);
    expect(parseFloat(animDur)).toBeLessThanOrEqual(0.001);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  });

  test('K93: Listed editor & media messages render through Toast (not plain #ref-status-line), and "Inserted." fires', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);
    await safeGoto(page, `/admin/entries/${fixtures.entryId}`);
    await page.locator('#ref-field-title').waitFor({ state: 'visible', timeout: 5000 });

    // 1. "No changes to save." via Save button when clean
    await page.locator('#ref-btn-save').click();
    await expect(page.locator('[data-c="toast"]').filter({ hasText: /No changes to save/i })).toBeVisible();
    await expect(page.locator('#ref-status-line')).toHaveCount(0);

    // 2. "Inserted." fires on media insert
    await page.evaluate(() => (window as any).clearAllToasts());
    await page.click('#ref-fmt-image');
    const mediaDialog = page.locator('#ref-media-dialog');
    await mediaDialog.waitFor({ state: 'visible', timeout: 5000 });
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64'
    );
    await page.locator('#ref-media-file').setInputFiles({
      name: 'k93-pixel.png',
      mimeType: 'image/png',
      buffer: tinyPng,
    });
    await page.locator('#ref-media-alt').fill('K93 test image');
    await page.locator('#ref-media-submit').click();
    await expect(page.locator('[data-c="toast"][data-tone="success"]').filter({ hasText: /Inserted/i })).toBeVisible();

    // 3. Button-initiated async failure renders danger Toast
    await page.route('**/api/entries/**', async (route) => {
      if (route.request().method() === 'PATCH' || route.request().method() === 'PUT') {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Simulated save failure' }) });
      } else {
        await route.continue();
      }
    });
    await page.locator('#ref-field-title').fill('Modified title for K93 failure test');
    await page.locator('#ref-btn-save').click();
    await expect(page.locator('[data-c="toast"][data-tone="danger"]')).toBeVisible();
    await page.unroute('**/api/entries/**');
  });

  test('K94: Text-button hit box >= 32px (44px coarse rule), gap >= 8px +/-1, hover fill differs from rest', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await safeGoto(page, '/admin/_gallery');
    await page.setViewportSize({ width: 1280, height: 900 });

    const textBtn = page.locator('.lp-btn-text').first();
    await expect(textBtn).toBeVisible();
    const box = await textBtn.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(32);

    const restBg = await textBtn.evaluate((el) => getComputedStyle(el).backgroundColor);
    await textBtn.hover();
    await expect.poll(async () => textBtn.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(restBg);

    // Verify coarse pointer 44px rule exists in CSS
    const polishCss = readFileSync(resolve(REPO_ROOT, 'packages/ui-admin/src/templates/dghl-polish.css'), 'utf8');
    expect(polishCss).toMatch(/@media\s*\(pointer:\s*coarse\)[\s\S]*\.lp-btn-text[\s\S]*--lp-size-target-min/);

    // Check ActionBar item gap between adjacent buttons >= 8px (+/-1 -> >= 7px)
    const gapPx = await page.evaluate(() => {
      const bars = Array.from(document.querySelectorAll<HTMLElement>('.lp-action-bar, .lp-item-actions'));
      for (const bar of bars) {
        const btns = Array.from(bar.querySelectorAll<HTMLElement>('.lp-btn')).filter((b) => b.offsetWidth > 0);
        if (btns.length >= 2) {
          const r0 = btns[0].getBoundingClientRect();
          const r1 = btns[1].getBoundingClientRect();
          if (Math.abs(r0.top - r1.top) < 8) {
            return Math.round(r1.left - r0.right);
          }
        }
      }
      return -1;
    });
    expect(gapPx).toBeGreaterThanOrEqual(7);
  });

  test('K95 / I12: Z-ladder tokens enforced, no shared overlay values, modal hides format bar, launcher sits above drawer, elementFromPoint passes', async ({ page }) => {
    // Static CSS check: zero literal z-index
    const baseline = JSON.parse(readFileSync(resolve(REPO_ROOT, 'docs/design/css-baseline.json'), 'utf8'));
    expect(baseline.rules['no-literal-z-index']).toBe(0);

    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);
    await safeGoto(page, `/admin/entries/${fixtures.entryId}`);
    await page.setViewportSize({ width: 1280, height: 800 });

    // Verify z-ladder token values on :root
    const zLadder = await page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement);
      const get = (v: string) => parseInt(cs.getPropertyValue(v).trim(), 10);
      return {
        sticky: get('--lp-z-sticky'),
        drawer: get('--lp-z-drawer'),
        popover: get('--lp-z-popover'),
        modal: get('--lp-z-modal'),
        toast: get('--lp-z-toast'),
        skip: get('--lp-z-skip'),
      };
    });
    expect(zLadder).toEqual({
      sticky: 200,
      drawer: 400,
      popover: 500,
      modal: 600,
      toast: 700,
      skip: 1000,
    });
    // No two distinct overlay families share a value
    expect(new Set(Object.values(zLadder)).size).toBe(Object.values(zLadder).length);

    // Launcher panel sits above open drawer, and focusable controls in launcher pass elementFromPoint
    const drawerBtn = page.locator('#ref-btn-entries, #btn-editor-entries-drawer').first();
    if (await drawerBtn.isVisible()) await drawerBtn.click();
    await page.locator('#lp-launcher-btn').click();
    await page.locator('#lp-launcher-panel:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });

    const zOrderCheck = await page.evaluate(() => {
      const launcher = document.getElementById('lp-launcher-panel');
      const drawer = document.querySelector('.lp-editor-drawer, .lp-drawer-panel') as HTMLElement | null;
      const lz = launcher ? parseInt(getComputedStyle(launcher).zIndex || '0', 10) : 0;
      const dz = drawer ? parseInt(getComputedStyle(drawer).zIndex || '0', 10) : 0;
      const links = Array.from(launcher?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? []);
      const occluded = links
        .map((el) => {
          el.scrollIntoView({ block: 'nearest' });
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return null;
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return hit && (hit === el || el.contains(hit) || hit.contains(el)) ? null : el.textContent?.trim();
        })
        .filter(Boolean);
      return { lz, dz, occluded };
    });
    expect(zOrderCheck.lz).toBeGreaterThan(zOrderCheck.dz);
    expect(zOrderCheck.occluded).toEqual([]);
    await page.keyboard.press('Escape');

    // Open media dialog -> uses modal tier (600) & hides format bar
    await page.click('#ref-fmt-image');
    await page.locator('#ref-media-dialog:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
    const modalCheck = await page.evaluate(() => {
      const dlg = document.getElementById('ref-media-dialog')!;
      const bar = document.querySelector('.lp-format-bar') as HTMLElement | null;
      return {
        dialogZ: parseInt(getComputedStyle(dlg).zIndex || '0', 10),
        formatBarVisibility: bar ? getComputedStyle(bar).visibility : 'none',
      };
    });
    expect(modalCheck.dialogZ).toBe(600);
    if (modalCheck.formatBarVisibility !== 'none') {
      expect(modalCheck.formatBarVisibility).toBe('hidden');
    }
  });

  test('K96: Media error renders below File control (field column, not row) at 320 and 1280 for all 3 error states', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);

    for (const vp of [
      { width: 320, height: 640 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(vp);
      for (const id of ['editor-media-error-oversize', 'editor-media-error-quota', 'editor-media-error-network']) {
        const entry = WP17_MANIFEST.find((e) => e.id === id)!;
        await navigateToManifestEntry(page, entry, fixtures, 'light');
        const geom = await page.evaluate(() => {
          const input = document.getElementById('ref-media-file');
          const err = document.querySelector('#ref-media-dialog .lp-field-error') as HTMLElement | null;
          if (!input || !err) return null;
          const ir = input.getBoundingClientRect();
          const er = err.getBoundingClientRect();
          return {
            inputBottom: ir.bottom,
            inputLeft: ir.left,
            errTop: er.top,
            errLeft: er.left,
            insideField: !!err.closest('.lp-field'),
          };
        });
        expect(geom, `[K96] ${id} @ ${vp.width}px must render .lp-field-error`).not.toBeNull();
        expect(geom!.insideField).toBe(true);
        expect(geom!.errTop).toBeGreaterThanOrEqual(geom!.inputBottom - 2);
        expect(Math.abs(geom!.errLeft - geom!.inputLeft)).toBeLessThanOrEqual(24);
      }
    }
  });

  test('K97: Empty-state CTA has on-accent color, no underline, and zero .lp-empty-state a rules in CSS', async ({ page }) => {
    const resetCss = readFileSync(resolve(REPO_ROOT, 'packages/ui-admin/src/base/reset-and-typography.css'), 'utf8');
    expect(resetCss).not.toMatch(/\.lp-empty-state\s+a\b/);

    await ensureAdminLoggedIn(page);
    await safeGoto(page, '/admin/entries');

    const ctaStyle = await page.evaluate(() => {
      const wrap = document.createElement('div');
      wrap.className = 'lp-empty-state';
      const a = document.createElement('a');
      a.href = '#';
      a.className = 'lp-btn lp-btn-primary lp-btn-sm';
      a.textContent = 'Create';
      wrap.appendChild(a);
      document.body.appendChild(wrap);
      const cs = getComputedStyle(a);
      const color = cs.color;
      const textDecorationLine = cs.textDecorationLine;
      const probe = document.createElement('span');
      probe.style.color = 'var(--lp-color-text-on-accent)';
      document.body.appendChild(probe);
      const expectedColor = getComputedStyle(probe).color;
      probe.remove();
      wrap.remove();
      return { color, expectedColor, textDecorationLine };
    });
    expect(ctaStyle.color).toBe(ctaStyle.expectedColor);
    expect(ctaStyle.textDecorationLine).toBe('none');
  });

  test('K98 / I13: Stacked subtitle/status left edge == title left edge (+/-1px) on import settings files and entries list at 320 and 1280', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);
    const importSettingsEntry = WP17_MANIFEST.find((e) => e.id === 'import-review')!;
    const entriesEntry = WP17_MANIFEST.find((e) => e.id === 'entries')!;

    for (const vp of [
      { width: 320, height: 800 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(vp);

      // 1. Import Step 2 (Settings): uploaded file items (#import-settings-files-list [data-c="Item"])
      await navigateToManifestEntry(page, importSettingsEntry, fixtures, 'light');
      const importDiffs = await page.evaluate(() => {
        const items = Array.from(document.querySelectorAll<HTMLElement>('#import-settings-files-list [data-c="Item"]'));
        return items.map((item, idx) => {
          const title = item.querySelector<HTMLElement>('.lp-item-title');
          const subtitle = item.querySelector<HTMLElement>('.lp-item-subtitle');
          if (!title || !subtitle) return { idx, missing: true, stacked: false, titleLeft: 0, subLeft: 0, delta: 999 };
          const tr = title.getBoundingClientRect();
          const sr = subtitle.getBoundingClientRect();
          const stacked = sr.top >= tr.bottom - 2;
          return {
            idx,
            missing: false,
            stacked,
            titleLeft: Math.round(tr.left),
            subLeft: Math.round(sr.left),
            delta: Math.abs(sr.left - tr.left),
          };
        });
      });
      expect(importDiffs.length, `[K98/I13] @ ${vp.width}px import-settings must render > 0 file items`).toBeGreaterThan(0);
      for (const d of importDiffs) {
        expect(d.missing, `[K98/I13] @ ${vp.width}px import file #${d.idx} must have title and subtitle`).toBe(false);
        expect(d.stacked, `[K98/I13] @ ${vp.width}px import file #${d.idx} subtitle must stack under title`).toBe(true);
        expect(d.delta, `[K98/I13] @ ${vp.width}px import file #${d.idx} subLeft=${d.subLeft} vs titleLeft=${d.titleLeft}`).toBeLessThanOrEqual(1);
      }

      // 2. Live admin state with statusLabel items (Entries list): stacked .lp-item-status left edge == .lp-item-title left edge (+/-1px)
      await navigateToManifestEntry(page, entriesEntry, fixtures, 'light');
      const statusDiffs = await page.evaluate(() => {
        const items = Array.from(document.querySelectorAll<HTMLElement>('[data-c="Item"]')).filter(
          (item) => item.querySelector('.lp-item-title') && item.querySelector('.lp-item-status')
        );
        return items.map((item, idx) => {
          const title = item.querySelector<HTMLElement>('.lp-item-title')!;
          const status = item.querySelector<HTMLElement>('.lp-item-status')!;
          const tr = title.getBoundingClientRect();
          const sr = status.getBoundingClientRect();
          const stacked = sr.top >= tr.bottom - 2;
          return {
            idx,
            stacked,
            titleLeft: Math.round(tr.left),
            statusLeft: Math.round(sr.left),
            delta: Math.abs(sr.left - tr.left),
          };
        });
      });
      expect(statusDiffs.length, `[K98/I13] @ ${vp.width}px entries must render > 0 items with statusLabel`).toBeGreaterThan(0);
      const stackedStatuses = statusDiffs.filter((d) => d.stacked);
      if (vp.width <= 320) {
        expect(stackedStatuses.length, `[K98/I13] @ ${vp.width}px entries must have stacked .lp-item-status items`).toBeGreaterThan(0);
      }
      for (const d of stackedStatuses) {
        expect(d.delta, `[K98/I13] @ ${vp.width}px entry #${d.idx} statusLeft=${d.statusLeft} vs titleLeft=${d.titleLeft}`).toBeLessThanOrEqual(1);
      }
    }
  });

  test('K99: Decorative image control is fully visible and unoccluded after scrolling media dialog body at 320x568', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);
    await page.setViewportSize({ width: 320, height: 568 });
    await safeGoto(page, `/admin/entries/${fixtures.mediaEntryId}`);
    await page.click('#ref-fmt-image');
    await page.locator('#ref-media-dialog:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });

    const check = await page.evaluate(() => {
      const body = document.querySelector('#ref-media-dialog .lp-dialog-body') as HTMLElement | null;
      const footer = document.querySelector('#ref-media-dialog .lp-dialog-footer') as HTMLElement | null;
      const label = document.querySelector('label[for="ref-media-decorative"]') as HTMLElement | null;
      if (!body || !label) return null;
      body.scrollTop = body.scrollHeight;
      const lr = label.getBoundingClientRect();
      const fr = footer ? footer.getBoundingClientRect() : { top: window.innerHeight };
      const hit = document.elementFromPoint(lr.left + Math.min(20, lr.width / 2), lr.top + lr.height / 2);
      return {
        labelBottom: Math.round(lr.bottom),
        footerTop: Math.round(fr.top),
        occluded: !(hit && (hit === label || label.contains(hit) || hit.contains(label))),
      };
    });
    expect(check).not.toBeNull();
    expect(check!.labelBottom).toBeLessThanOrEqual(check!.footerTop + 1);
    expect(check!.occluded).toBe(false);
  });

  test('K100: Harness dark != light background, 0 duplicate hashes across states, and pub-work-entry (?view=article) differs from structured', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    // Dark != light background check
    const target = WP17_MANIFEST.find((e) => e.id === 'today')!;
    await navigateToManifestEntry(page, target, fixtures, 'light');
    const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await navigateToManifestEntry(page, target, fixtures, 'dark');
    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBg).not.toBe(lightBg);

    // pub-work-entry (?view=article) differs from pub-work-entry-structured
    const pubArticle = PUBLIC_STATES.find((e) => e.id === 'pub-work-entry')!;
    const pubStructured = PUBLIC_STATES.find((e) => e.id === 'pub-work-entry-structured')!;
    expect(pubArticle.route).toContain('view=article');

    const hashes = new Map<string, string>();
    for (const id of [
      'setup-step-2',
      'setup-step-3',
      'setup-step-6',
      'calibration-toggled',
      'toast-undo',
      'toast-stack',
      'toast-draft-restored',
      'toast-failure',
    ]) {
      const entry = WP17_MANIFEST.find((e) => e.id === id)!;
      await navigateToManifestEntry(page, entry, fixtures, 'light');
      const buf = await page.screenshot({ fullPage: false });
      const hash = createHash('sha256').update(buf).digest('hex');
      const dup = [...hashes.entries()].find(([, h]) => h === hash);
      expect(dup, `[K100] Duplicate PNG hash between ${id} and ${dup?.[0]}`).toBeUndefined();
      hashes.set(id, hash);
    }

    await safeGoto(page, pubArticle.route);
    const articleBuf = await page.screenshot({ fullPage: false });
    const articleHash = createHash('sha256').update(articleBuf).digest('hex');
    await safeGoto(page, pubStructured.route);
    const structuredBuf = await page.screenshot({ fullPage: false });
    const structuredHash = createHash('sha256').update(structuredBuf).digest('hex');
    expect(articleHash).not.toBe(structuredHash);
  });
});
