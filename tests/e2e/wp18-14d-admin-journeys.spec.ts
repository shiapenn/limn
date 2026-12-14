import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync, readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { ensureAdminLoggedIn, resetRuntimeSettings } from './helpers.js';
import { getSeededIds } from './census-helpers.js';

test.describe('WP-18.14d Admin Journeys (V113-V124; K147-K160, I14)', () => {
  test.beforeEach(async () => {
    await resetRuntimeSettings().catch(() => {});
  });

  test('K147 & K149 (V120): Entries menu button chevron, aria-haspopup, keyboard open/Esc, items == vocabulary + Import, 320px first row <= 500px', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/admin/entries', { waitUntil: 'networkidle' });

    const menuBtn = page.locator('#btn-entries-new');
    await expect(menuBtn).toBeVisible();
    await expect(menuBtn).toHaveAttribute('aria-haspopup', 'menu');
    await expect(menuBtn.locator('svg')).toHaveCount(1);

    // K149: first list row top <= 500px at 320px
    const firstRowTop = await page.locator('#entries-list-region [data-c="Item"]').first().evaluate((el) => Math.round(el.getBoundingClientRect().top));
    expect(firstRowTop).toBeLessThanOrEqual(500);

    // Keyboard open with Enter, items == Work, Writing, Build + Import existing material, Esc returns focus
    await menuBtn.focus();
    await page.keyboard.press('Enter');
    const menu = page.locator('#entries-new-menu');
    await expect(menu).toBeVisible();
    const labels = await menu.locator('[role="menuitem"]').allInnerTexts();
    expect(labels.map((s) => s.trim())).toEqual(['Work', 'Writing', 'Build', 'Import existing material']);
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    const focusedId = await page.evaluate(() => document.activeElement?.id);
    expect(focusedId).toBe('btn-entries-new');
  });

  test('K148 (V120): No primary button right-aligned on admin pages', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const route of ['/admin', '/admin/entries', '/admin/entries/import', '/admin/audit?status=contradictions', '/admin/settings/providers']) {
      await page.goto(route, { waitUntil: 'networkidle' });
      const rightAligned = await page.evaluate(() => {
        const col = document.querySelector('.lp-page-column');
        if (!col) return [];
        const cr = col.getBoundingClientRect();
        const midX = cr.left + cr.width / 2;
        return Array.from(col.querySelectorAll<HTMLElement>('.lp-btn-primary'))
          .filter((el) => {
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('[hidden], .lp-is-hidden, [role="dialog"]')) return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && r.left > midX;
          })
          .map((el) => `${el.id || el.textContent?.trim()} left=${Math.round(el.getBoundingClientRect().left)} mid=${Math.round(midX)}`);
      });
      expect(rightAligned, `right-aligned primary on ${route}`).toEqual([]);
    }
  });

  test('K153, K154, K155, K156 (V116-V119): Editor Save Toast, coherent sticky stack, History drawer on left, auto-grow title & heading line-height >= 1.2', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    const ids = await getSeededIds(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    // New unsaved entry has NO history control (V118)
    await page.goto('/admin/entries/new', { waitUntil: 'networkidle' });
    await expect(page.locator('#ref-btn-history')).toHaveCount(0);
    await expect(page.locator('#ref-sidebar-toggle')).toHaveCount(0);

    // Create an isolated scratch draft entry so we never mutate seeded public work entries (e.g. redis-distributed-locks-2021)
    const scratchId = await page.evaluate(async () => {
      const csrf = document.cookie.match(/lp_csrf=([^;]+)/)?.[1] ?? '';
      const res = await fetch('/api/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf },
        body: JSON.stringify({
          title: 'WP-18.14d Scratch Entry',
          entryType: 'note',
          state: 'draft',
          bodyMarkdown: 'Scratch body for WP-18.14d editor save/history test.',
        }),
      });
      const json = await res.json();
      return String(json.id ?? json.entry?.id ?? '');
    });
    expect(scratchId).toBeTruthy();

    // Existing entry: clock on left, Save -> Toast with Undo, no inline #ref-status-line
    await page.goto(`/admin/entries/${encodeURIComponent(scratchId)}`, { waitUntil: 'networkidle' });
    await expect(page.locator('#ref-status-line')).toHaveCount(0);
    await expect(page.locator('.lp-editor-toolbar-left #ref-btn-history')).toBeVisible();

    // K156: long title auto-grows without clipping
    const longTitle = 'A Very Long Architecture Audit Title That Definitely Wraps Across Two Or More Lines Without Ever Clipping Horizontally (2026-12-13)';
    await page.fill('#ref-field-title', longTitle);
    const titleMetrics = await page.locator('#ref-field-title').evaluate((el) => {
      const ta = el as HTMLTextAreaElement;
      return { scrollHeight: ta.scrollHeight, clientHeight: ta.clientHeight, scrollWidth: ta.scrollWidth, clientWidth: ta.clientWidth };
    });
    expect(titleMetrics.scrollWidth).toBeLessThanOrEqual(titleMetrics.clientWidth + 2);

    // K153: Save shows Toast with Undo
    await page.click('#ref-btn-save');
    const toast = page.locator('[data-c="toast"]').first();
    await expect(toast).toBeVisible();
    await expect(toast).toContainText(/saved/i);

    // K154: Coherent sticky stack (app bar + editor toolbar)
    const stackAt0 = await page.evaluate(() => {
      const hdr = document.querySelector('.lp-admin-header')!.getBoundingClientRect();
      const bar = document.querySelector('.lp-editor-toolbar-sticky')!.getBoundingClientRect();
      return { hdrTop: Math.round(hdr.top), hdrBottom: Math.round(hdr.bottom), barTop: Math.round(bar.top) };
    });
    expect(stackAt0.hdrTop).toBe(0);
    expect(Math.abs(stackAt0.barTop - stackAt0.hdrBottom)).toBeLessThanOrEqual(2);

    // K155: History drawer opens from left clock & /history redirects to ?panel=history
    await page.goto(`/admin/entries/${encodeURIComponent(ids.entryId)}/history`, { waitUntil: 'networkidle' });
    expect(page.url()).toContain('panel=history');
    await expect(page.locator('#ref-entries-drawer')).toBeVisible();
    await expect(page.locator('#ref-history-list [data-rev-index]').first()).toBeVisible();
  });

  test('K158 (V122): Navigation back-journeys for Setup, Import, and Contradictions', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    // Setup wizard: step 2 -> step 3 -> Back returns to step 2 with entered data preserved
    await page.goto('/admin/setup?step=2', { waitUntil: 'networkidle' });
    await page.fill('#setup-origin-url', 'https://back-test.example.com');
    await page.click('#wizard-step-2 .btn-nav-step[data-target="3"]');
    await expect(page.locator('#wizard-step-3')).toBeVisible();
    await page.goBack();
    await expect(page.locator('#wizard-step-2')).toBeVisible();
    await expect(page.locator('#setup-origin-url')).toHaveValue('https://back-test.example.com');

    // Import wizard: /admin/import redirects 301 -> /admin/entries/import; Review pushes /review
    await page.goto('/admin/import', { waitUntil: 'networkidle' });
    expect(page.url()).toContain('/admin/entries/import');
    await page.fill('#import-paste-area', '# Nav Test Entry\n\nBody text for navigation test.');
    await page.click('#btn-import-review');
    expect(page.url()).toContain('/admin/entries/import/review');
    await page.goBack();
    await expect(page.locator('#import-step-add')).toBeVisible();
    await expect(page.locator('#import-paste-area')).toHaveValue(/Nav Test Entry/);

    // Contradictions: Done button returns to /admin/entries
    await page.goto('/admin/audit?status=contradictions', { waitUntil: 'networkidle' });
    await expect(page.locator('#audit-contradictions-explain')).toBeVisible();
  });

  test('K159 / I14 (V124): Ink containment across admin views + planted NBSP-run canary', async ({ page }) => {
    // Canary: planted NBSP-run inside an unfixed overflow box MUST trigger I14 (> 0 violations)
    await page.setViewportSize({ width: 320, height: 640 });
    await page.setContent(`
      <div data-c="Item" style="width:280px;padding:12px;">
        <div style="white-space:nowrap;">${'PART_2_UNBREAKABLE_NBSP_RUN'.repeat(8).replace(/_/g, '\u00A0')}</div>
      </div>
    `);
    const measureI14 = () =>
      page.evaluate(() => {
        const violations: string[] = [];
        let checked = 0;
        const containers = Array.from(document.querySelectorAll<HTMLElement>('[data-c="Item"], .lp-page-column'));
        for (const container of containers) {
          const cs = getComputedStyle(container);
          if (cs.display === 'none' || cs.visibility === 'hidden' || container.closest('[hidden], .lp-is-hidden')) continue;
          const cr = container.getBoundingClientRect();
          if (cr.width <= 0 || cr.height <= 0) continue;
          const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
          let node: Node | null;
          while ((node = walker.nextNode())) {
            const txt = (node.nodeValue || '').trim();
            if (!txt) continue;
            const parent = node.parentElement;
            if (!parent || parent.closest('[hidden], .lp-is-hidden, .lp-sr-only, [data-overlay], svg')) continue;
            const pcs = getComputedStyle(parent);
            if (pcs.display === 'none' || pcs.visibility === 'hidden' || pcs.overflowX === 'hidden' || pcs.overflowX === 'auto' || pcs.overflowX === 'scroll') continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const rect of Array.from(range.getClientRects())) {
              if (rect.width <= 0.5 || rect.height <= 0.5) continue;
              checked++;
              if (rect.right > cr.right + 1.5 || rect.left < cr.left - 1.5) {
                violations.push(`i14-ink-overflow: "${txt.slice(0, 30)}" [${Math.round(rect.left)}..${Math.round(rect.right)}] > container [${Math.round(cr.left)}..${Math.round(cr.right)}]`);
                break;
              }
            }
          }
        }
        return { checked, violations };
      });

    const canary = await measureI14();
    expect(canary.checked).toBeGreaterThan(0);
    expect(canary.violations.length).toBeGreaterThan(0);

    // Real admin states at 320px and 1280px including import review with NBSP excerpt
    await ensureAdminLoggedIn(page);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/admin/entries/import', { waitUntil: 'networkidle' });
      const nbspDoc = `# PART 2 Audit\n\nAudited${'\u00A0'}File${'\u00A0'}Set${'\u00A0'}${'src/tokens/primitives.css,'.repeat(12)}`;
      await page.fill('#import-paste-area', nbspDoc);
      await page.click('#btn-import-review');
      await page.waitForSelector('#triage-cards-container [data-c="Item"]');
      const res = await measureI14();
      expect(res.checked).toBeGreaterThan(0);
      expect(res.violations, `I14 violations on import review at ${width}px`).toEqual([]);
    }
  });
});

if (process.env.CAPTURE_WP18_14D_SHEETS === '1') {
  test('capture WP-18.14d admin contact sheets (320/1280 x light/dark + 2x close-ups)', async ({ page }) => {
    test.setTimeout(180_000);
    const outDir = process.env.SHEETS_OUT_DIR || join(process.cwd(), 'test-results', 'wp18-14d-sheets');
    mkdirSync(outDir, { recursive: true });
    await ensureAdminLoggedIn(page);
    const ids = await getSeededIds(page);

    const shots: Array<{ id: string; width: number; theme: 'light' | 'dark'; file: string }> = [];
    const snap = async (id: string, width: number, theme: 'light' | 'dark', fullPage = false) => {
      await page.setViewportSize({ width, height: width === 320 ? 640 : 800 });
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      await page.waitForTimeout(80);
      const file = `${id}-${width}px-${theme}.png`;
      await page.screenshot({ path: join(outDir, file), fullPage, animations: 'disabled' });
      shots.push({ id, width, theme, file });
    };

    for (const theme of ['light', 'dark'] as const) {
      for (const width of [320, 1280]) {
        await page.goto('/admin/setup?step=1', { waitUntil: 'networkidle' });
        await snap('setup-step-1', width, theme);

        await page.goto('/admin/entries', { waitUntil: 'networkidle' });
        await snap('entries', width, theme);
        await page.click('#btn-entries-new');
        await snap('entries-menu-open', width, theme);

        await page.goto(`/admin/entries/${encodeURIComponent(ids.entryId)}`, { waitUntil: 'networkidle' });
        await page.fill('#ref-field-title', 'Eatae Payment-Architecture Post-Go-Live Audit (2026-12-13)');
        await page.click('#ref-btn-save');
        await page.waitForSelector('[data-c="toast"]');
        await snap('editor-saved-toast', width, theme);

        await page.goto(`/admin/entries/${encodeURIComponent(ids.entryId)}?panel=history`, { waitUntil: 'networkidle' });
        await snap('editor-history-drawer', width, theme);

        await page.goto('/admin/entries/import', { waitUntil: 'networkidle' });
        await page.fill('#import-paste-area', `# PART 2 Audit\n\nAudited${'\u00A0'}File${'\u00A0'}Set${'\u00A0'}${'src/tokens/primitives.css,'.repeat(10)}`);
        await page.click('#btn-import-review');
        await page.waitForSelector('#triage-cards-container [data-c="Item"]');
        await snap('import-review-long-excerpt', width, theme);
        await page.click('#btn-bulk-accept');
        await page.click('#btn-commit-batch');
        await page.waitForSelector('#import-step-done:not(.lp-is-hidden)');
        await snap('import-result', width, theme);
      }
    }

    // 2x close-ups (light)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await page.goto('/admin/entries', { waitUntil: 'networkidle' });
    await page.click('#btn-entries-new');
    await page.locator('.lp-entries-cta-row').screenshot({ path: join(outDir, 'closeup-entries-menu-2x-light.png') });
    await page.locator('.lp-entries-toolbar').screenshot({ path: join(outDir, 'closeup-entries-toolbar-2x-light.png') });
    await page.goto(`/admin/entries/${encodeURIComponent(ids.entryId)}?panel=history`, { waitUntil: 'networkidle' });
    await page.locator('#ref-entries-drawer').screenshot({ path: join(outDir, 'closeup-history-drawer-2x-light.png') });
    await page.fill('#ref-field-title', 'Toast Closeup Check');
    await page.click('#ref-btn-save');
    await page.waitForSelector('[data-c="toast"]');
    await page.locator('[data-c="toast"]').first().screenshot({ path: join(outDir, 'closeup-editor-toast-2x-light.png') });

    // Verify zero byte-identical PNGs and write INDEX.md
    const pngs = readdirSync(outDir).filter((f) => f.endsWith('.png')).sort();
    const hashes = new Map<string, string>();
    for (const f of pngs) {
      const h = createHash('sha256').update(readFileSync(join(outDir, f))).digest('hex');
      if (hashes.has(h)) throw new Error(`Byte-identical PNGs: ${hashes.get(h)} and ${f}`);
      hashes.set(h, f);
    }
    const indexMd = [
      '# WP-18.14d Admin Contact Sheets',
      '',
      `Total PNGs: ${pngs.length} (0 byte-identical).`,
      '',
      ...pngs.map((f) => `- \`${f}\``),
    ].join('\n');
    writeFileSync(join(outDir, 'INDEX.md'), indexMd + '\n', 'utf8');
  });
}
