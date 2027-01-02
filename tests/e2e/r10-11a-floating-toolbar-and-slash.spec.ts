import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { ensureAdminLoggedIn } from './helpers.js';
import { getCsrfHeaders } from './wp17-manifest.js';

test.describe('R10-11a Floating Selection Toolbar, Slash/Format-Bar Parity & Button Block', () => {
  test('1. Floating selection toolbar opens on text selection with Bold, Italic, Link (inline popover), shortcuts, Escape & blur hide', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/admin/entries/new', { waitUntil: 'networkidle' });

    // Inline format bar no longer contains Bold, Italic, Link, or single Heading
    await expect(page.locator('#ref-fmt-bold')).toHaveCount(0);
    await expect(page.locator('#ref-fmt-italic')).toHaveCount(0);
    await expect(page.locator('#ref-fmt-link')).toHaveCount(0);
    await expect(page.locator('#ref-fmt-heading')).toHaveCount(0);

    const selToolbar = page.locator('#ref-selection-toolbar');
    await expect(selToolbar).toHaveAttribute('role', 'toolbar');
    await expect(selToolbar).toHaveAttribute('aria-label', 'Text formatting');
    await expect(selToolbar).toBeHidden();

    const pm = page.locator('#ref-tiptap-editor .ProseMirror');
    await pm.click();
    await page.keyboard.type('Alpha Beta Gamma');

    // Collapsed caret keeps floating toolbar hidden
    await expect(selToolbar).toBeHidden();

    // Double-click "Beta" to select it -> floating selection toolbar appears near selection
    const pEl = pm.locator('p').first();
    const box = await pEl.boundingBox();
    expect(box).not.toBeNull();
    // Select "Beta" via keyboard (10x ArrowLeft from end of "Alpha Beta Gamma" -> 4x Shift+ArrowRight)
    for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft');
    for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowRight');

    await expect(selToolbar).toBeVisible();

    // Toolbar is positioned near the selection and within viewport bounds
    const pos = await page.evaluate(() => {
      const sel = window.getSelection();
      const selRect = sel && sel.rangeCount > 0 ? sel.getRangeAt(0).getBoundingClientRect() : null;
      const tbRect = document.getElementById('ref-selection-toolbar')!.getBoundingClientRect();
      return {
        selTop: selRect?.top ?? 0,
        selBottom: selRect?.bottom ?? 0,
        tbTop: tbRect.top,
        tbBottom: tbRect.bottom,
        tbLeft: tbRect.left,
        tbRight: tbRect.right,
        vw: window.innerWidth,
        vh: window.innerHeight,
      };
    });
    expect(pos.tbTop).toBeGreaterThanOrEqual(0);
    expect(pos.tbBottom).toBeLessThanOrEqual(pos.vh);
    expect(pos.tbLeft).toBeGreaterThanOrEqual(0);
    expect(pos.tbRight).toBeLessThanOrEqual(pos.vw);
    const vDist = Math.min(Math.abs(pos.selTop - pos.tbBottom), Math.abs(pos.tbTop - pos.selBottom));
    expect(vDist).toBeLessThan(64);

    // Bold & Italic toggle with aria-pressed states
    const boldBtn = page.locator('#ref-sel-bold');
    const italicBtn = page.locator('#ref-sel-italic');
    const linkBtn = page.locator('#ref-sel-link');

    await expect(boldBtn).toHaveAttribute('aria-pressed', 'false');
    await boldBtn.click();
    await expect(pm.locator('strong', { hasText: 'Beta' })).toBeVisible();
    await expect(boldBtn).toHaveAttribute('aria-pressed', 'true');

    await italicBtn.click();
    await expect(pm.locator('em', { hasText: 'Beta' })).toBeVisible();
    await expect(italicBtn).toHaveAttribute('aria-pressed', 'true');

    // Inline link popover applies URL and updates aria-pressed
    await linkBtn.click();
    const linkInput = page.locator('#ref-sel-link-input');
    await expect(linkInput).toBeVisible();
    await linkInput.fill('https://example.com/guide');
    await page.keyboard.press('Enter');

    const appliedLink = pm.locator('a[href="https://example.com/guide"]', { hasText: 'Beta' });
    await expect(appliedLink).toBeVisible();
    await expect(linkBtn).toHaveAttribute('aria-pressed', 'true');

    // Re-opening link form shows existing URL and Remove button works
    await linkBtn.click();
    await expect(linkInput).toHaveValue('https://example.com/guide');
    await expect(page.locator('#ref-sel-link-remove')).toBeVisible();
    await page.locator('#ref-sel-link-remove').click();
    await expect(pm.locator('a[href="https://example.com/guide"]')).toHaveCount(0);
    await expect(linkBtn).toHaveAttribute('aria-pressed', 'false');

    // Escape dismisses floating toolbar without clearing text
    await expect(selToolbar).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(selToolbar).toBeHidden();

    // Keyboard shortcuts Ctrl/Cmd+B and Ctrl/Cmd+I still work
    // Click past end of first paragraph to collapse selection & clear dismissed state
    await pm.locator('p').first().click({ position: { x: 300, y: 12 } });
    await page.keyboard.press('Enter');
    await page.keyboard.type('ShortcutWord');
    // Double-click ShortcutWord
    const secondP = pm.locator('p').nth(1);
    const secondBox = await secondP.boundingBox();
    expect(secondBox).not.toBeNull();
    await page.mouse.dblclick(secondBox!.x + 30, secondBox!.y + secondBox!.height / 2);
    await expect(selToolbar).toBeVisible();

    await page.keyboard.press('ControlOrMeta+b');
    await expect(secondP.locator('strong')).toContainText('ShortcutWord');
    await expect(boldBtn).toHaveAttribute('aria-pressed', 'true');

    await page.keyboard.press('ControlOrMeta+i');
    await expect(secondP.locator('em')).toContainText('ShortcutWord');
    await expect(italicBtn).toHaveAttribute('aria-pressed', 'true');

    // Blur (clicking title field) hides selection toolbar
    await page.locator('#ref-field-title').click();
    await expect(selToolbar).toBeHidden();

    // Verify floating toolbar also opens when selecting text in heading, list, quote, and code blocks
    await page.click('#ref-btn-source-toggle');
    await page.fill(
      '#ref-field-body',
      '# HeadingWord\n\n- BulletWord\n\n> QuoteWord\n\n```\nCodeWord\n```'
    );
    await page.click('#ref-btn-source-toggle');

    for (const sel of ['h1', 'li p', 'blockquote p', 'pre code']) {
      const target = pm.locator(sel).first();
      const tb = await target.boundingBox();
      expect(tb, `bounding box for ${sel}`).not.toBeNull();
      await page.mouse.dblclick(tb!.x + 24, tb!.y + tb!.height / 2);
      await expect(selToolbar, `selection toolbar visible for ${sel}`).toBeVisible();
    }
  });

  test('2. Slash menu and #ref-format-bar share Text first, H1/H2/H3, consistent block commands, divider, and Button', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/admin/entries/new', { waitUntil: 'networkidle' });

    // Format bar order & unique icons/labels
    const fmtAudit = await page.evaluate(() => {
      const bar = document.getElementById('ref-format-bar')!;
      const btns = Array.from(bar.querySelectorAll<HTMLButtonElement>('button'));
      const ids = btns.map((b) => b.id);
      const labels = btns.map((b) => b.getAttribute('aria-label') || '');
      const titles = btns.map((b) => b.getAttribute('title') || '');
      const icons = btns.map((b) => b.getAttribute('data-icon-name') || '');
      const dividers = bar.querySelectorAll('.lp-format-bar-divider').length;
      return { ids, labels, titles, icons, dividers };
    });

    expect(fmtAudit.ids[0]).toBe('ref-fmt-text');
    expect(fmtAudit.ids.slice(0, 12)).toEqual([
      'ref-fmt-text',
      'ref-fmt-h1',
      'ref-fmt-h2',
      'ref-fmt-h3',
      'ref-fmt-bullet',
      'ref-fmt-ordered',
      'ref-fmt-quote',
      'ref-fmt-code',
      'ref-fmt-image',
      'ref-fmt-video',
      'ref-fmt-columns',
      'ref-fmt-button',
    ]);
    expect(fmtAudit.dividers).toBeGreaterThanOrEqual(1);
    expect(fmtAudit.labels.every((l) => l.length > 0)).toBe(true);
    expect(fmtAudit.titles.every((t) => t.length > 0)).toBe(true);
    expect(new Set(fmtAudit.icons).size).toBe(fmtAudit.icons.length);

    // Format bar H1 / H2 / H3 and Text conversion back to paragraph
    const pm = page.locator('#ref-tiptap-editor .ProseMirror');
    await pm.click();
    await page.keyboard.type('Convertible line');

    await page.click('#ref-fmt-h1');
    await expect(pm.locator('h1', { hasText: 'Convertible line' })).toBeVisible();

    await page.click('#ref-fmt-h2');
    await expect(pm.locator('h2', { hasText: 'Convertible line' })).toBeVisible();

    await page.click('#ref-fmt-h3');
    await expect(pm.locator('h3', { hasText: 'Convertible line' })).toBeVisible();

    await page.click('#ref-fmt-text');
    await expect(pm.locator('p', { hasText: 'Convertible line' })).toBeVisible();
    await expect(pm.locator('h3')).toHaveCount(0);

    // Ordered list button in format bar works, and Text lifts back to paragraph
    await page.click('#ref-fmt-ordered');
    await expect(pm.locator('ol li', { hasText: 'Convertible line' })).toBeVisible();
    await page.click('#ref-fmt-text');
    await expect(pm.locator('ol')).toHaveCount(0);
    await expect(pm.locator('p', { hasText: 'Convertible line' })).toBeVisible();

    // Slash menu order: Text first, H1/H2/H3, divider before Button
    await pm.locator('p').first().click({ position: { x: 300, y: 12 } });
    await page.keyboard.press('Enter');
    await page.keyboard.type('/');
    const slashMenu = page.locator('#ref-slash-menu');
    await expect(slashMenu).toBeVisible();

    const slashAudit = await page.evaluate(() => {
      const menu = document.getElementById('ref-slash-menu')!;
      const children = Array.from(menu.children).map((el) => ({
        cmd: el.getAttribute('data-slash-cmd'),
        label: (el.textContent || '').trim(),
        isDivider: el.getAttribute('data-slash-divider') === 'true',
        hidden: el.hasAttribute('hidden'),
      }));
      return children;
    });

    expect(slashAudit[0]).toMatchObject({ cmd: 'text', label: 'Text', hidden: false });
    expect(slashAudit[1]).toMatchObject({ cmd: 'h1', label: 'Heading 1', hidden: false });
    expect(slashAudit[2]).toMatchObject({ cmd: 'h2', label: 'Heading 2', hidden: false });
    expect(slashAudit[3]).toMatchObject({ cmd: 'h3', label: 'Heading 3', hidden: false });

    const dividerIdx = slashAudit.findIndex((c) => c.isDivider);
    const buttonIdx = slashAudit.findIndex((c) => c.cmd === 'button');
    expect(dividerIdx).toBeGreaterThan(3);
    expect(slashAudit[dividerIdx].hidden).toBe(false);
    expect(buttonIdx).toBe(dividerIdx + 1);
    expect(slashAudit[buttonIdx]).toMatchObject({ cmd: 'button', label: 'Button', hidden: false });

    // Filtering to /button hides the divider (no dangling separator) and shows Button
    await page.keyboard.type('button');
    await expect(slashMenu.locator('[data-slash-divider="true"]')).toBeHidden();
    await expect(slashMenu.locator('button[data-slash-cmd="button"]')).toBeVisible();
    await page.keyboard.press('Escape');

    // /text converts a heading back to paragraph
    await page.keyboard.press('Enter');
    await page.click('#ref-fmt-h2');
    await page.keyboard.type('Heading to flatten /text');
    await expect(slashMenu.locator('button[data-slash-cmd="text"]')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(pm.locator('p', { hasText: 'Heading to flatten' })).toBeVisible();
  });

  test('3. Button block inserts via /button & #ref-fmt-button, allows editing text + linking via floating toolbar, round-trips Markdown, and renders cleanly on public page', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/admin/entries/new', { waitUntil: 'networkidle' });

    const pm = page.locator('#ref-tiptap-editor .ProseMirror');
    await pm.click();

    // Insert Button via /button slash command
    await page.keyboard.type('/button');
    const slashBtn = page.locator('#ref-slash-menu button[data-slash-cmd="button"]');
    await expect(slashBtn).toBeVisible();
    await slashBtn.click();

    const btnBlock = pm.locator('.lp-editor-button-block[data-button-block="true"]').first();
    await expect(btnBlock).toBeVisible();
    await expect(btnBlock).toHaveText('Button');

    // Edit label text inside the button block (double-click selects "Button" cross-platform)
    await btnBlock.dblclick();
    await page.keyboard.type('ExploreGuide');
    await expect(btnBlock).toHaveText('ExploreGuide');

    // Select the button label text via double-click -> floating selection toolbar opens -> attach Link
    const btnBox = await btnBlock.boundingBox();
    expect(btnBox).not.toBeNull();
    await page.mouse.dblclick(btnBox!.x + btnBox!.width / 2, btnBox!.y + btnBox!.height / 2);

    const selToolbar = page.locator('#ref-selection-toolbar');
    await expect(selToolbar).toBeVisible();
    await page.click('#ref-sel-link');
    await page.fill('#ref-sel-link-input', 'https://example.com/cta');
    await page.click('#ref-sel-link-apply');

    const btnLink = btnBlock.locator('a[href="https://example.com/cta"]');
    await expect(btnLink).toHaveText('ExploreGuide');

    // Insert a second Button via #ref-fmt-button after pressing Enter to exit first button
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.click('#ref-fmt-button');
    await expect(pm.locator('.lp-editor-button-block[data-button-block="true"]')).toHaveCount(2);

    // Verify Markdown source round-trip
    await page.click('#ref-btn-source-toggle');
    const sourceVal = await page.locator('#ref-field-body').inputValue();
    expect(sourceVal).toContain(':::button\n[ExploreGuide](https://example.com/cta)\n:::');
    expect(sourceVal).toContain(':::button\nButton\n:::');

    // Switch back to rich editor -> both button blocks and link survive identically
    await page.click('#ref-btn-source-toggle');
    await expect(pm.locator('.lp-editor-button-block[data-button-block="true"]')).toHaveCount(2);
    await expect(pm.locator('.lp-editor-button-block a[href="https://example.com/cta"]')).toHaveText('ExploreGuide');

    // Visual distinction: buttonBlock has distinct accent fill & compact width vs paragraph
    const styleCheck = await page.evaluate(() => {
      const btn = document.querySelector<HTMLElement>('.lp-editor-button-block')!;
      const pmEl = document.querySelector<HTMLElement>('#ref-tiptap-editor .ProseMirror')!;
      const btnCs = getComputedStyle(btn);
      const pmCs = getComputedStyle(pmEl);
      return {
        btnBg: btnCs.backgroundColor,
        pmBg: pmCs.backgroundColor,
        btnWidth: btn.getBoundingClientRect().width,
        pmWidth: pmEl.getBoundingClientRect().width,
      };
    });
    expect(styleCheck.btnBg).not.toBe(styleCheck.pmBg);
    expect(styleCheck.btnWidth).toBeLessThan(styleCheck.pmWidth * 0.7);

    // Accessibility check with button block + floating toolbar open
    const btnBox2 = await btnBlock.boundingBox();
    await page.mouse.dblclick(btnBox2!.x + btnBox2!.width / 2, btnBox2!.y + btnBox2!.height / 2);
    await expect(selToolbar).toBeVisible();
    const axe = await new AxeBuilder({ page }).analyze();
    const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious, JSON.stringify(serious, null, 2)).toHaveLength(0);

    // Verify public rendering of :::button directive on a real published entry, then clean up
    const headers = await getCsrfHeaders(page);
    const slug = `r10-11a-button-cta-${Date.now()}`;
    const bodyMd = 'Intro paragraph.\n\n:::button\n[Explore the guide](https://example.com/cta)\n:::';
    const preview = await (
      await page.request.post('/api/entries/redaction-preview', {
        headers,
        data: { entryId: 'draft', text: bodyMd },
      })
    ).json();
    const created = await (
      await page.request.post('/api/entries', {
        headers,
        data: {
          title: 'R10-11a Button Block Public Render',
          slug,
          profile: 'case-study',
          visibility: 'public',
          body_md: bodyMd,
          redactionPreviewToken: preview.redactionPreviewToken,
        },
      })
    ).json();
    expect(created.entry?.id).toBeTruthy();

    try {
      await page.goto(`/work/${slug}`, { waitUntil: 'networkidle' });
      const pubCta = page.locator('.pub-button-block a.btn.btn-primary');
      await expect(pubCta).toBeVisible();
      await expect(pubCta).toHaveText('Explore the guide');
      await expect(pubCta).toHaveAttribute('href', 'https://example.com/cta');
    } finally {
      await page.request.delete(`/api/entries/${encodeURIComponent(created.entry.id)}`, { headers });
    }
  });
});
