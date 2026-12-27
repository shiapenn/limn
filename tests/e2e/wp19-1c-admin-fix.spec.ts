import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn, resetRuntimeSettings, safeGoto } from './helpers.js';

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');

test.describe('WP-19.1c Admin Fix-Forward (K135-K136 & Settings > Site hosting)', () => {
  test.afterAll(async () => {
    await resetRuntimeSettings();
  });

  test('K135: Setup step 3 Model group uses Choice fieldset reset, label-role legend, trailing indicator, and Connected StatusLine with S3 gap', async ({
    page,
  }) => {
    await resetRuntimeSettings();
    await ensureAdminLoggedIn(page);
    await safeGoto(page, '/admin/setup?step=3');
    await page.locator('#wizard-step-3:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });

    // Select OpenAI Compatible to reveal the Model Choice group
    await page.locator('label[for="provider-opt-openai"]').click();
    await page.locator('#setup-provider-model-choice').waitFor({ state: 'visible', timeout: 5000 });

    const modelAudit = await page.evaluate(() => {
      const providerGroup = document.querySelector('#lp-provider-choice') as HTMLElement | null;
      const providerCard = document.querySelector('#lp-provider-choice .lp-choice-card') as HTMLElement | null;
      const modelGroup = document.querySelector('#setup-provider-model-choice') as HTMLElement | null;
      const legend = modelGroup?.querySelector('legend') as HTMLElement | null;
      const modelList = modelGroup?.querySelector('.lp-choice-list') as HTMLElement | null;
      const modelCards = Array.from(modelGroup?.querySelectorAll('.lp-choice-card') ?? []) as HTMLElement[];

      if (!providerGroup || !providerCard || !modelGroup || !legend || !modelList || modelCards.length === 0) {
        return { ok: false, reason: 'missing elements' };
      }

      const mgCs = getComputedStyle(modelGroup);
      const legCs = getComputedStyle(legend);
      const provCs = getComputedStyle(providerCard);
      const modCs = getComputedStyle(modelCards[0]);

      const legRect = legend.getBoundingClientRect();
      const firstCardRect = modelCards[0].getBoundingClientRect();
      const legendToListGap = Math.round(firstCardRect.top - legRect.bottom);

      const indicators = modelCards.map((card) => {
        const dot = card.querySelector('.lp-choice-radio-dot') as HTMLElement | null;
        const title = card.querySelector('.lp-choice-card-title') as HTMLElement | null;
        if (!dot || !title) return { hasDot: false, trailing: false };
        const dotRect = dot.getBoundingClientRect();
        const titleRect = title.getBoundingClientRect();
        return {
          hasDot: dotRect.width > 0 && dotRect.height > 0,
          trailing: dotRect.left > titleRect.left,
        };
      });

      return {
        ok: true,
        providerTag: providerGroup.tagName,
        modelTag: modelGroup.tagName,
        modelBorderTop: parseFloat(mgCs.borderTopWidth),
        modelBorderLeft: parseFloat(mgCs.borderLeftWidth),
        modelPaddingTop: parseFloat(mgCs.paddingTop),
        legendFontSize: parseFloat(legCs.fontSize),
        legendFontWeight: parseInt(legCs.fontWeight, 10),
        legendToListGap,
        providerRadius: provCs.borderRadius,
        modelRadius: modCs.borderRadius,
        providerPadding: provCs.padding,
        modelPadding: modCs.padding,
        indicators,
      };
    });

    expect(modelAudit.ok).toBe(true);
    expect(modelAudit.providerTag).toBe('FIELDSET');
    expect(modelAudit.modelTag).toBe('FIELDSET');
    expect(modelAudit.modelBorderTop).toBe(0);
    expect(modelAudit.modelBorderLeft).toBe(0);
    expect(modelAudit.modelPaddingTop).toBe(0);
    expect(modelAudit.legendFontSize).toBe(14);
    expect(modelAudit.legendFontWeight).toBe(500);
    expect(modelAudit.legendToListGap).toBeGreaterThanOrEqual(7);
    expect(modelAudit.legendToListGap).toBeLessThanOrEqual(9); // S2 = 8px
    expect(modelAudit.modelRadius).toBe(modelAudit.providerRadius);
    expect(modelAudit.modelPadding).toBe(modelAudit.providerPadding);
    for (const ind of modelAudit.indicators!) {
      expect(ind.hasDot).toBe(true);
      expect(ind.trailing).toBe(true);
    }

    // Intercept PUT /api/settings to simulate Connected state cleanly
    await page.route('**/api/settings', async (route) => {
      if (route.request().method() === 'PUT') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true, provider: 'openai', model: 'gpt-4o-mini' }),
        });
        return;
      }
      await route.continue();
    });

    await page.fill('#lp-provider-key', 'test-placeholder-value');
    await page.locator('#lp-provider-test-save').click();
    await expect(page.locator('#setup-provider-status')).toBeVisible();
    await expect(page.locator('#setup-provider-status')).toContainText('Connected');

    const statusAudit = await page.evaluate(() => {
      const actionBar = document.querySelector('#setup-provider-details .lp-action-bar') as HTMLElement | null;
      const statusEl = document.querySelector('#setup-provider-status') as HTMLElement | null;
      const icon = statusEl?.querySelector('svg.lp-status-icon') as SVGElement | null;
      if (!actionBar || !statusEl) return { ok: false };
      const abRect = actionBar.getBoundingClientRect();
      const stRect = statusEl.getBoundingClientRect();
      return {
        ok: true,
        hasIcon: Boolean(icon && icon.getBoundingClientRect().width >= 14),
        isStatusLine: statusEl.classList.contains('lp-status-line') && statusEl.classList.contains('lp-status-line-ok'),
        gap: Math.round(stRect.top - abRect.bottom),
      };
    });

    expect(statusAudit.ok).toBe(true);
    expect(statusAudit.hasIcon).toBe(true);
    expect(statusAudit.isStatusLine).toBe(true);
    // ActionBar -> feedback = S3 (16px)
    expect(statusAudit.gap).toBeGreaterThanOrEqual(14);
    expect(statusAudit.gap).toBeLessThanOrEqual(18);
  });

  test('K136: focus-visible outline is non-none on text buttons and hover vs focus captures differ', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await safeGoto(page, '/admin/import');
    await page.fill(
      '#import-paste-area',
      '# Architecture Note\n\nDocumented design decisions for the edge gateway.\n\n---\n\n# Postgres Advisory Locks\n\nMigrated webhook workers to advisory locks.',
    );
    await page.locator('#btn-import-review, #btn-generate-plan').first().click();
    await Promise.race([
      page.locator('#import-step-triage:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 }),
      page.locator('#import-step-plan:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 }),
    ]);
    const proceedBtn = page.locator('#btn-proceed-triage');
    if (await proceedBtn.isVisible().catch(() => false)) {
      await proceedBtn.click();
    }
    await page.locator('#import-step-triage:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });

    const cluster = page.locator('#triage-card-0 [data-c="ActionBar"], #triage-card-0 .lp-action-bar').first();
    const leaveOutBtn = cluster.locator('[data-item-action="leave-out"]').first();

    // Hover capture
    await leaveOutBtn.hover();
    await page.waitForTimeout(120);
    const hoverPng = await cluster.screenshot();

    // Real keyboard focus-visible capture (move mouse off, focus previous button, Tab to leaveOutBtn)
    await page.mouse.move(0, 0);
    await page.evaluate(() => {
      const prev = document.querySelector('#triage-card-0 [data-item-action="include"]') as HTMLElement | null;
      if (prev) prev.focus();
    });
    await page.keyboard.press('Tab');
    await page.waitForTimeout(100);

    const focusMetrics = await leaveOutBtn.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        isActive: document.activeElement === el,
        matchesFocusVisible: el.matches(':focus-visible'),
        outlineStyle: cs.outlineStyle,
        outlineWidth: parseFloat(cs.outlineWidth),
      };
    });

    expect(focusMetrics.isActive).toBe(true);
    expect(focusMetrics.matchesFocusVisible).toBe(true);
    expect(focusMetrics.outlineStyle).not.toBe('none');
    expect(focusMetrics.outlineWidth).toBeGreaterThanOrEqual(2);

    const focusPng = await cluster.screenshot();
    const hoverHash = createHash('sha256').update(hoverPng).digest('hex');
    const focusHash = createHash('sha256').update(focusPng).digest('hex');
    expect(focusHash).not.toBe(hoverHash);

    // Check every visible text button in the cluster has non-none outline under keyboard focus-visible
    const allTextBtns = cluster.locator('.lp-btn-text:visible');
    const tbCount = await allTextBtns.count();
    expect(tbCount).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < tbCount; i++) {
      await page.keyboard.press('Tab');
      const activeOutline = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || !el.classList.contains('lp-btn-text')) return null;
        const cs = getComputedStyle(el);
        return {
          focusVisible: el.matches(':focus-visible'),
          outlineStyle: cs.outlineStyle,
          outlineWidth: parseFloat(cs.outlineWidth),
        };
      });
      if (activeOutline) {
        expect(activeOutline.focusVisible).toBe(true);
        expect(activeOutline.outlineStyle).not.toBe('none');
        expect(activeOutline.outlineWidth).toBeGreaterThanOrEqual(2);
      }
    }

    // Contact-sheet capture script must use real keyboard focus-visible (not programmatic textBtn.focus())
    const sheetSrc = readFileSync(resolve(REPO_ROOT, 'tests/e2e/wp17-contact-sheets.spec.ts'), 'utf8');
    expect(sheetSrc).not.toContain('await textBtn.focus()');
  });

  test('START d: Settings > Site shows a selected hosting option by default and reflects saved value after reload', async ({
    page,
  }) => {
    await resetRuntimeSettings();
    await ensureAdminLoggedIn(page);
    await safeGoto(page, '/admin/settings/site');

    // On fresh/default state (even when API defaults to legacy free-cloud), one hosting option is selected
    const defaultChecked = await page.locator('input[name="hosting-preset"]:checked').getAttribute('value');
    expect(defaultChecked).toBe('hobbyist-docker');

    // Select private-local, save, reload, verify it remains selected
    await page.locator('label.lp-choice:has(input[name="hosting-preset"][value="private-local"])').click();
    await page.locator('#btn-save-settings-module').click();
    await expect(page.locator('#lp-toast-region [data-c="toast"][data-tone="success"]', { hasText: 'Saved' })).toBeVisible();

    await page.reload({ waitUntil: 'networkidle' });
    const reloadedChecked = await page.locator('input[name="hosting-preset"]:checked').getAttribute('value');
    expect(reloadedChecked).toBe('private-local');
  });
});
