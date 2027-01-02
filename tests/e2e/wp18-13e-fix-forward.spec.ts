import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn, resetRuntimeSettings, safeGoto } from './helpers.js';
import { navigateToManifestEntry, seedManifestFixtures, WP17_MANIFEST } from './wp17-manifest.js';

test.describe('WP-18.13d Fix-Forward Canaries (K101-K105, I7b)', () => {
  test.afterAll(async () => {
    await resetRuntimeSettings();
  });

  test('K101: Toast containment and V90 placement at 320px for all 4 toast states in light and dark', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);
    await page.setViewportSize({ width: 320, height: 640 });

    const toastIds = ['toast-undo', 'toast-stack', 'toast-draft-restored', 'toast-failure'];
    for (const id of toastIds) {
      const entry = WP17_MANIFEST.find((m) => m.id === id);
      expect(entry, `manifest must include ${id}`).toBeTruthy();
      for (const theme of ['light', 'dark'] as const) {
        await navigateToManifestEntry(page, entry!, fixtures);
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => r())));

        const geom = await page.evaluate(() => {
          const region = document.getElementById('lp-toast-region');
          const bar = document.querySelector<HTMLElement>('.lp-admin-header');
          const toasts = Array.from(document.querySelectorAll<HTMLElement>('[data-c="toast"]'));
          if (!region || toasts.length === 0) return { ok: false, reason: 'missing region or toasts' };
          const rr = region.getBoundingClientRect();
          const barH = bar ? Math.round(bar.getBoundingClientRect().height) : 48;
          const expectedTop = barH + 8;
          const outOfBounds: string[] = [];
          if (rr.left < -1 || rr.right > window.innerWidth + 1) {
            outOfBounds.push(`region [${Math.round(rr.left)}, ${Math.round(rr.right)}] outside [0, ${window.innerWidth}]`);
          }
          if (Math.abs(Math.round(rr.top) - expectedTop) > 2) {
            outOfBounds.push(`region top=${Math.round(rr.top)} != appBar(${barH}) + S2(8) = ${expectedTop}`);
          }
          for (const t of toasts) {
            const tr = t.getBoundingClientRect();
            if (tr.left < -1 || tr.right > window.innerWidth + 1) {
              outOfBounds.push(`toast "${t.textContent?.trim()}" [${Math.round(tr.left)}, ${Math.round(tr.right)}] outside [0, ${window.innerWidth}]`);
            }
          }
          return {
            ok: outOfBounds.length === 0,
            outOfBounds,
            width: Math.round(rr.width),
            centeredDiff: Math.abs(Math.round(rr.left) - Math.round(window.innerWidth - rr.right)),
          };
        });

        expect(geom.ok, `[K101] ${id}@320 (${theme}): ${JSON.stringify(geom)}`).toBe(true);
        expect(geom.width!).toBeLessThanOrEqual(288);
        expect(geom.centeredDiff!).toBeLessThanOrEqual(2);
      }
    }
  });

  test('K102: Dismiss button appears ONLY on persistent danger toasts; Undo toast shows Undo only', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await safeGoto(page, '/admin');

    await page.evaluate(() => {
      (window as any).clearAllToasts();
      (window as any).showToast({ message: 'Entry is now unlisted.', tone: 'neutral', actionLabel: 'Undo' });
      (window as any).showToast({ message: 'Inserted.', tone: 'success' });
      (window as any).showToast({ message: 'Could not save entry. Try again.', tone: 'danger' });
    });

    const neutralToast = page.locator('[data-c="toast"][data-tone="neutral"]');
    const successToast = page.locator('[data-c="toast"][data-tone="success"]');
    const dangerToast = page.locator('[data-c="toast"][data-tone="danger"]');

    await expect(neutralToast.locator('.lp-toast-action')).toHaveCount(1);
    await expect(neutralToast.locator('.lp-toast-dismiss')).toHaveCount(0);
    await expect(successToast.locator('.lp-toast-dismiss')).toHaveCount(0);
    await expect(dangerToast.locator('.lp-toast-dismiss')).toHaveCount(1);
  });

  test('K103: No raw HTTP status codes or raw error codes in toast copy or gallery busy specimen', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);
    const failureEntry = WP17_MANIFEST.find((m) => m.id === 'toast-failure')!;
    await navigateToManifestEntry(page, failureEntry, fixtures);

    const toastText = (await page.locator('[data-c="toast"][data-tone="danger"]').textContent()) ?? '';
    expect(toastText).toContain('Could not save entry. Try again.');
    expect(toastText).not.toMatch(/\bHTTP\s+\d{3}\b/i);
    expect(toastText).not.toMatch(/\bERR_[A-Z0-9_]+\b/);

    // Gallery busy-button specimens use spinner pattern, not ellipsis
    await safeGoto(page, '/admin/_gallery');
    const busyButtons = page.locator('#gallery-state-buttons [aria-busy="true"]');
    const busyCount = await busyButtons.count();
    expect(busyCount).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < busyCount; i++) {
      const btn = busyButtons.nth(i);
      const txt = (await btn.textContent()) ?? '';
      expect(txt, 'Busy button must not use ellipsis').not.toMatch(/[…\.]{2,}|…/);
      await expect(btn.locator('[data-busy-spinner="true"]')).toHaveCount(1);
    }
  });

  test('K104: Precondition guard enforces editor-drawer-launcher shows drawer with launcher above it', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);
    const entry = WP17_MANIFEST.find((m) => m.id === 'editor-drawer-launcher')!;
    expect(entry.preconditions?.length ?? 0).toBeGreaterThanOrEqual(2);

    await page.setViewportSize({ width: 1280, height: 800 });
    await navigateToManifestEntry(page, entry, fixtures);

    const check = await page.evaluate(() => {
      const drawer = document.getElementById('ref-entries-drawer');
      const launcher = document.getElementById('lp-launcher-panel');
      if (!drawer || !launcher) return { ok: false, reason: 'missing elements' };
      const dr = drawer.getBoundingClientRect();
      const lr = launcher.getBoundingClientRect();
      const dz = Number(getComputedStyle(drawer).zIndex) || 0;
      const lz = Number(getComputedStyle(launcher).zIndex) || 0;
      return {
        ok: dr.width > 0 && dr.height > 0 && lr.width > 0 && lr.height > 0 && lz > dz,
        drawerW: Math.round(dr.width),
        launcherW: Math.round(lr.width),
        dz,
        lz,
      };
    });
    expect(check.ok, `[K104] drawer+launcher precondition: ${JSON.stringify(check)}`).toBe(true);
  });

  test('K105: Real import text-button action ("Remove") changes computed background on hover', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await safeGoto(page, '/admin/entries/import');
    await page.locator('#import-files-input[data-import-ready="true"]').waitFor({ state: 'attached', timeout: 5000 });
    await page.setInputFiles('#import-files-input', {
      name: 'real-cluster-test.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('# Real Cluster Test\n\nDocumented design decisions for the edge gateway.\n'),
    });
    await page.locator('#import-files-list [data-c="Item"]').first().waitFor({ state: 'visible', timeout: 5000 });

    const removeBtn = page.locator('#import-files-list [data-remove-file]').first();
    await expect(removeBtn).toBeVisible();
    const restBg = await removeBtn.evaluate((el) => getComputedStyle(el).backgroundColor);
    await removeBtn.hover();
    await page.waitForTimeout(100);
    const hoverBg = await removeBtn.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(hoverBg, '[K105] Remove text button hover background must differ from rest').not.toBe(restBg);
  });

  test('I7b (V97): Every visible fixed/absolute element stays inside [0, viewport width] across toast & overlay states', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);
    const ids = ['toast-undo', 'toast-stack', 'toast-draft-restored', 'toast-failure', 'editor-drawer-launcher'];
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 640 });
      for (const id of ids) {
        const entry = WP17_MANIFEST.find((m) => m.id === id)!;
        await navigateToManifestEntry(page, entry, fixtures);
        const violations = await page.evaluate((vw) => {
          const errs: string[] = [];
          for (const el of Array.from(document.querySelectorAll<HTMLElement>('*'))) {
            const cs = getComputedStyle(el);
            if (cs.position !== 'fixed' && cs.position !== 'absolute') continue;
            if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
            if (el.classList.contains('lp-sr-only') || el.classList.contains('sr-only')) continue;
            const r = el.getBoundingClientRect();
            if (r.width <= 1 || r.height <= 1) continue;
            if (r.left < -1 || r.right > vw + 1) {
              errs.push(`${cs.position} ${el.id || el.className || el.tagName} [${Math.round(r.left)}, ${Math.round(r.right)}] outside [0, ${vw}]`);
            }
          }
          return errs;
        }, width);
        expect(violations, `[I7b] ${id}@${width}`).toEqual([]);
      }
    }
  });
});
