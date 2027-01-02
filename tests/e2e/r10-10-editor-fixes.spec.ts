import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn } from './helpers.js';

test.describe('R10-10 Editor Fixes (History, Slash Menu, Media Dialog, Headings, Save Label)', () => {
  test('1. New entry shows History icon with empty state and Save live-updates History drawer without leaving editor', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/admin/entries/new', { waitUntil: 'networkidle' });

    const historyBtn = page.locator('#ref-btn-history');
    const historyDrawer = page.locator('#ref-entries-drawer');
    await expect(historyBtn).toBeVisible();
    await expect(historyDrawer).toBeHidden();

    // Open History on brand-new unsaved entry -> clean empty state
    await historyBtn.click();
    await expect(historyDrawer).toBeVisible();
    await expect(page.locator('#ref-history-list')).toContainText('No saved versions yet.');
    await expect(page.locator('#ref-history-list [data-rev-id]')).toHaveCount(0);

    // Keep History drawer open while saving a new entry -> rev 1 appears live!
    const title = `R10-10 History Live Test ${Date.now()}`;
    await page.fill('#ref-field-title', title);
    const pm = page.locator('#ref-tiptap-editor .ProseMirror');
    await pm.click();
    await page.keyboard.type('First revision live body text.');
    await page.click('#ref-btn-save');

    await page.waitForURL((url) => /\/admin\/entries\/[^/]+$/.test(url.pathname) && !url.pathname.endsWith('/new'));
    await expect(page.locator('#ref-history-list [data-rev-id]')).toHaveCount(1, { timeout: 10000 });
    await expect(page.locator('#ref-history-list')).toContainText('Current');
    await expect(page.locator('#ref-history-list')).toContainText('First revision live body text.');

    // Edit body and Save again -> rev 2 appears live without closing/re-opening History!
    await pm.click();
    await page.keyboard.press('Enter');
    await page.keyboard.type('Second revision live update.');
    await page.click('#ref-btn-save');
    await expect(page.locator('#ref-history-list [data-rev-id]')).toHaveCount(2, { timeout: 10000 });
    await expect(page.locator('#ref-history-list .lp-history-card').first()).toContainText('Current');

    // Clean up scratch entry
    await page.click('#ref-btn-delete');
    await expect(page.locator('#ref-delete-dialog')).toBeVisible();
    await page.click('#ref-delete-confirm');
    await page.waitForURL((url) => url.pathname === '/admin/entries');
  });

  test('2. Slash menu reliably re-opens after typing text/paragraphs/Escape and positions near active caret', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/admin/entries/new', { waitUntil: 'networkidle' });

    const pm = page.locator('#ref-tiptap-editor .ProseMirror');
    const slashMenu = page.locator('#ref-slash-menu');
    await pm.click();

    // Type several paragraphs so caret moves well down the writing surface
    for (let i = 1; i <= 6; i++) {
      await page.keyboard.type(`Paragraph ${i} with enough prose text to move the caret down the editor.`);
      await page.keyboard.press('Enter');
    }

    // URL with slashes must NOT trigger slash menu
    await page.keyboard.type('Reference link https://example.com/docs/editor');
    await expect(slashMenu).toBeHidden();

    // Typing space + / opens slash menu near the caret (not stuck at top: 40px)
    await page.keyboard.type(' /');
    await expect(slashMenu).toBeVisible();

    const posMetrics = await page.evaluate(() => {
      const sel = window.getSelection();
      const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
      const caretRect = range ? range.getBoundingClientRect() : null;
      const menuEl = document.getElementById('ref-slash-menu')!;
      const wrapEl = document.querySelector('.lp-editor-surface-wrap')!;
      const menuRect = menuEl.getBoundingClientRect();
      const wrapRect = wrapEl.getBoundingClientRect();
      return {
        caretTop: caretRect ? caretRect.top : 0,
        caretBottom: caretRect ? caretRect.bottom : 0,
        menuTop: menuRect.top,
        menuBottom: menuRect.bottom,
        menuLeft: menuRect.left,
        menuRight: menuRect.right,
        wrapTop: wrapRect.top,
        vh: window.innerHeight,
        vw: window.innerWidth,
      };
    });

    // Menu must stay inside viewport bounds
    expect(posMetrics.menuTop).toBeGreaterThanOrEqual(0);
    expect(posMetrics.menuBottom).toBeLessThanOrEqual(posMetrics.vh);
    expect(posMetrics.menuLeft).toBeGreaterThanOrEqual(0);
    expect(posMetrics.menuRight).toBeLessThanOrEqual(posMetrics.vw);
    // Menu must NOT be pinned to top: 40px when caret is 6+ paragraphs down
    expect(posMetrics.menuTop - posMetrics.wrapTop).toBeGreaterThan(100);
    // Menu must be anchored near caret (either directly below or flipped cleanly above)
    const verticalDist = Math.min(
      Math.abs(posMetrics.menuTop - posMetrics.caretBottom),
      Math.abs(posMetrics.caretTop - posMetrics.menuBottom)
    );
    expect(verticalDist).toBeLessThan(80);

    // Dismiss with Escape, then press Enter and re-open with /h2
    await page.keyboard.press('Escape');
    await expect(slashMenu).toBeHidden();

    await page.keyboard.press('Enter');
    await page.keyboard.type('/h2');
    await expect(slashMenu).toBeVisible();
    await page.keyboard.press('Enter');
    await page.keyboard.type('Reopened Heading');
    await expect(pm.locator('h2', { hasText: 'Reopened Heading' })).toBeVisible();

    // After Shift+Enter (hardBreak), typing / also opens the slash menu
    await page.keyboard.press('Enter');
    await page.keyboard.type('Before break');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('/quote');
    await expect(slashMenu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(slashMenu).toBeHidden();
  });

  test('3. Media dialog Close button & Caption focus ring are unclipped and Cancel hover contrast >= 4.5:1 in light & dark themes', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    for (const theme of ['light', 'dark'] as const) {
      await page.goto(`/admin/entries/new?theme=${theme}`, { waitUntil: 'networkidle' });
      // Ensure theme attribute is applied even if localStorage had another preference
      await page.evaluate((t) => {
        localStorage.setItem('strata-theme', t);
        document.documentElement.setAttribute('data-theme', t);
      }, theme);

      await page.click('#ref-fmt-image');
      const dialog = page.locator('#ref-media-dialog');
      await expect(dialog).toBeVisible();

      // Verify Close button in top-right is unobstructed and its parent stack does not clip its focus ring
      const closeBtn = dialog.locator('.lp-dialog-header [data-lp-dialog-close]');
      await expect(closeBtn).toBeVisible();
      await closeBtn.focus();
      const closeAudit = await page.evaluate(() => {
        const panel = document.querySelector<HTMLElement>('#ref-media-dialog .lp-dialog-panel')!;
        const stack = panel.querySelector<HTMLElement>(':scope > .lp-stack')!;
        const btn = panel.querySelector<HTMLElement>('.lp-dialog-header [data-lp-dialog-close]')!;
        const panelRect = panel.getBoundingClientRect();
        const btnRect = btn.getBoundingClientRect();
        const cx = btnRect.left + btnRect.width / 2;
        const cy = btnRect.top + btnRect.height / 2;
        const hit = document.elementFromPoint(cx, cy);
        const stackOverflow = getComputedStyle(stack).overflow;
        return {
          hitMatches: Boolean(hit && (hit === btn || btn.contains(hit))),
          stackOverflow,
          topClearance: btnRect.top - panelRect.top,
          rightClearance: panelRect.right - btnRect.right,
        };
      });
      expect(closeAudit.hitMatches, `${theme}: Close button must not be obscured`).toBe(true);
      expect(closeAudit.stackOverflow, `${theme}: dialog stack must not clip close focus ring`).toBe('visible');
      expect(closeAudit.topClearance, `${theme}: Close button top clearance for 4px focus ring`).toBeGreaterThanOrEqual(4);
      expect(closeAudit.rightClearance, `${theme}: Close button right clearance for 4px focus ring`).toBeGreaterThanOrEqual(4);

      // Focus Caption input -> must be hit-testable, unclipped by dialog body, and not overlapped by footer
      const captionInput = page.locator('#ref-media-caption');
      await captionInput.scrollIntoViewIfNeeded();
      await captionInput.focus();
      const captionAudit = await page.evaluate(() => {
        const body = document.querySelector<HTMLElement>('#ref-media-dialog .lp-dialog-body')!;
        const footer = document.querySelector<HTMLElement>('#ref-media-dialog .lp-dialog-footer')!;
        const input = document.getElementById('ref-media-caption')!;
        const bodyRect = body.getBoundingClientRect();
        const footerRect = footer.getBoundingClientRect();
        const inpRect = input.getBoundingClientRect();
        const cx = inpRect.left + inpRect.width / 2;
        const cy = inpRect.top + inpRect.height / 2;
        const hit = document.elementFromPoint(cx, cy);
        return {
          hitMatches: hit === input,
          leftPad: inpRect.left - bodyRect.left,
          rightPad: bodyRect.right - inpRect.right,
          bottomPad: bodyRect.bottom - inpRect.bottom,
          aboveFooter: inpRect.bottom <= footerRect.top + 1,
        };
      });
      expect(captionAudit.hitMatches, `${theme}: Caption input must not be obscured`).toBe(true);
      expect(captionAudit.leftPad, `${theme}: Caption left focus ring clearance`).toBeGreaterThanOrEqual(3);
      expect(captionAudit.rightPad, `${theme}: Caption right focus ring clearance`).toBeGreaterThanOrEqual(3);
      expect(captionAudit.bottomPad, `${theme}: Caption bottom focus ring clearance`).toBeGreaterThanOrEqual(3);
      expect(captionAudit.aboveFooter, `${theme}: Caption must not be covered by dialog footer`).toBe(true);

      // Hover Cancel button -> WCAG AA contrast >= 4.5:1 in both light and dark themes
      const cancelBtn = page.locator('#ref-media-cancel');
      await cancelBtn.hover();
      const contrast = await page.evaluate(() => {
        const parseRgba = (css: string): [number, number, number, number] => {
          const m = css.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
          if (!m) return [0, 0, 0, 1];
          return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
        };
        const blend = (fg: [number, number, number, number], bg: [number, number, number]): [number, number, number] => {
          const a = fg[3];
          return [
            fg[0] * a + bg[0] * (1 - a),
            fg[1] * a + bg[1] * (1 - a),
            fg[2] * a + bg[2] * (1 - a),
          ];
        };
        const lum = ([r, g, b]: [number, number, number]) => {
          const ch = [r, g, b].map((v) => {
            const s = v / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
        };
        const btn = document.getElementById('ref-media-cancel')!;
        const panel = document.querySelector<HTMLElement>('#ref-media-dialog .lp-dialog-panel')!;
        const btnCs = getComputedStyle(btn);
        const panelBg = parseRgba(getComputedStyle(panel).backgroundColor);
        const btnBg = parseRgba(btnCs.backgroundColor);
        const effBg = blend(btnBg, [panelBg[0], panelBg[1], panelBg[2]]);
        const fg = parseRgba(btnCs.color);
        const effFg = blend(fg, effBg);
        const l1 = lum(effFg);
        const l2 = lum(effBg);
        const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        return { ratio, color: btnCs.color, bg: btnCs.backgroundColor };
      });
      expect(
        contrast.ratio,
        `${theme}: Cancel hover contrast ${contrast.ratio.toFixed(2)}:1 (fg=${contrast.color}, bg=${contrast.bg}) must be >= 4.5`
      ).toBeGreaterThanOrEqual(4.5);

      await cancelBtn.click();
      await expect(dialog).toBeHidden();
    }
  });

  test('4. Editor prose headings H1 > H2 > H3 > body have clear visual hierarchy', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/admin/entries/new', { waitUntil: 'networkidle' });

    // Populate H1, H2, H3, and body via source toggle -> rich view
    await page.click('#ref-btn-source-toggle');
    await page.fill(
      '#ref-field-body',
      '# Top Level Heading\n\n## Second Level Heading\n\n### Third Level Heading\n\nRegular body paragraph text.'
    );
    await page.click('#ref-btn-source-toggle');

    const pm = page.locator('#ref-tiptap-editor .ProseMirror');
    await expect(pm.locator('h1')).toHaveText('Top Level Heading');
    await expect(pm.locator('h2')).toHaveText('Second Level Heading');
    await expect(pm.locator('h3')).toHaveText('Third Level Heading');

    const sizes = await page.evaluate(() => {
      const pmEl = document.querySelector('#ref-tiptap-editor .ProseMirror')!;
      const read = (sel: string) => {
        const el = pmEl.querySelector(sel)!;
        const cs = getComputedStyle(el);
        return {
          fontSize: parseFloat(cs.fontSize),
          lineHeight: parseFloat(cs.lineHeight),
          fontWeight: parseInt(cs.fontWeight, 10),
        };
      };
      return { h1: read('h1'), h2: read('h2'), h3: read('h3'), p: read('p') };
    });

    expect(sizes.h1.fontSize).toBeGreaterThan(sizes.h2.fontSize);
    expect(sizes.h2.fontSize).toBeGreaterThan(sizes.h3.fontSize);
    expect(sizes.h3.fontSize).toBeGreaterThan(sizes.p.fontSize);
    expect(sizes.h1.fontSize - sizes.h2.fontSize).toBeGreaterThanOrEqual(4);
    expect(sizes.h2.fontSize - sizes.h3.fontSize).toBeGreaterThanOrEqual(4);
    expect(sizes.h1.lineHeight / sizes.h1.fontSize).toBeGreaterThanOrEqual(1.2);
    expect(sizes.h2.lineHeight / sizes.h2.fontSize).toBeGreaterThanOrEqual(1.2);
    expect(sizes.h3.lineHeight / sizes.h3.fontSize).toBeGreaterThanOrEqual(1.2);
  });

  test('5. Save button label stays consistently "Save" on SSR and across all client visibility transitions', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    // Initial SSR render on new entry
    await page.goto('/admin/entries/new', { waitUntil: 'networkidle' });
    await expect(page.locator('#ref-btn-save')).toHaveText('Save');

    // Draft fixture -> switch visibility to Unlisted -> back to Draft -> Publish to Public
    await page.goto('/admin/entries/editor?fixture=draft&theme=light', { waitUntil: 'networkidle' });
    await expect(page.locator('#ref-btn-save')).toHaveText('Save');

    await page.click('#ref-switch-settings');
    await page.check('input[name="ref-visibility-choice"][value="unlisted"]');
    await expect(page.locator('#ref-btn-save')).toHaveText('Save');

    await page.check('input[name="ref-visibility-choice"][value="draft"]');
    await expect(page.locator('#ref-btn-save')).toHaveText('Save');

    await page.click('#ref-btn-publish');
    await expect(page.locator('#ref-publish-dialog-status')).toContainText('No private details found.');
    await page.click('#ref-publish-confirm');
    await expect(page.locator('input[name="ref-visibility-choice"][value="public"]')).toBeChecked();
    await expect(page.locator('#ref-btn-save')).toHaveText('Save');
  });
});
