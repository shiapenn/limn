import { test, expect, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import { ensureAdminLoggedIn, resetRuntimeSettings } from './helpers.js';
import {
  WP17_MANIFEST,
  seedManifestFixtures,
  navigateToManifestEntry,
} from './wp17-manifest.js';
import { PUBLIC_STATES } from './public-states-manifest.js';

const OUT_DIR = process.env.SHEETS_OUT_DIR || join(process.cwd(), 'test-results', 'wp18-13e-contact-sheets');
const BEFORE_STAGING = process.env.SHEETS_BEFORE_DIR || '/tmp/wp18-13e-before-eccf875';

type ShotSpec = { width: number; height: number; theme: 'light' | 'dark' };
const SHOTS_FULL: ShotSpec[] = [
  { width: 320, height: 640, theme: 'light' },
  { width: 320, height: 640, theme: 'dark' },
  { width: 1280, height: 800, theme: 'light' },
  { width: 1280, height: 800, theme: 'dark' },
];

async function waitForVideosReady(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const videos = Array.from(document.querySelectorAll<HTMLVideoElement>('video'));
    await Promise.all(
      videos.map(
        (v) =>
          new Promise<void>((resolve) => {
            if (v.readyState >= 3) {
              v.pause();
              resolve();
              return;
            }
            const done = () => {
              v.pause();
              resolve();
            };
            v.addEventListener('canplay', done, { once: true });
            v.addEventListener('error', () => resolve(), { once: true });
            v.load();
            setTimeout(done, 4000);
          })
      )
    );
  });
}

async function prepCleanShot(page: Page, theme: 'light' | 'dark', strip?: string): Promise<string> {
  await page.mouse.move(-100, -100);
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  const bg = await page.evaluate(
    async ({ t, s }) => {
      const ae = document.activeElement as HTMLElement | null;
      if (ae && ae !== document.body && typeof ae.blur === 'function') ae.blur();
      document.documentElement.setAttribute('data-theme-switching', 'true');
      document.documentElement.setAttribute('data-theme', t);
      try {
        localStorage.setItem('strata-theme', t);
      } catch {
        /* ignore */
      }
      void document.documentElement.offsetHeight;
      document.documentElement.removeAttribute('data-theme-switching');
      if (s !== undefined) {
        let bar = document.getElementById('wp17-marker-strip');
        if (!bar) {
          bar = document.createElement('div');
          bar.id = 'wp17-marker-strip';
          bar.style.cssText =
            'position:static;margin-top:24px;background:#14202A;color:#E6ECEF;font:11px/16px monospace;padding:4px 8px;pointer-events:none;';
          document.body.appendChild(bar);
        }
        bar.textContent = s;
      }
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      return getComputedStyle(document.body).backgroundColor;
    },
    { t: theme, s: strip }
  );
  return bg;
}

test.describe('WP-18.13d Manifest-Driven Contact Sheets Capture (Admin + Public + 2x Close-Ups)', () => {
  test.afterAll(async () => {
    await resetRuntimeSettings();
  });

  test('captures 100% of WP17_MANIFEST + PUBLIC_STATES (x4), 6c95123 before/after, and all WP-18.13d 2x close-ups', async ({
    page,
    browser,
  }) => {
    test.skip(process.env.CAPTURE_WP17_SHEETS !== '1', 'Run with CAPTURE_WP17_SHEETS=1 to capture contact sheets');
    test.setTimeout(900_000);
    mkdirSync(OUT_DIR, { recursive: true });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ensureAdminLoggedIn(page);

    const fixtures = await seedManifestFixtures(page);
    const indexRows: Array<{ file: string; state: string; assertion: string; checkIds: string }> = [];
    const seenHashes = new Map<string, string>();
    const themeBgs = new Map<string, { light?: string; dark?: string }>();

    const recordAndValidate = (file: string, buf: Buffer, expectedWidth: number, state: string, assertion: string, checkIds: string) => {
      const pngWidth = buf.readUInt32BE(16);
      if (pngWidth !== expectedWidth) {
        throw new Error(`[V47] ${file}: captured width ${pngWidth}px != requested viewport ${expectedWidth}px`);
      }
      const hash = createHash('sha256').update(buf).digest('hex');
      const dup = seenHashes.get(hash);
      if (dup) {
        throw new Error(`[V81/K100] Duplicate byte-identical capture: ${file} === ${dup} (allowlist is empty)`);
      }
      seenHashes.set(hash, file);
      indexRows.push({ file, state, assertion, checkIds });
    };

    // 0. Copy genuine 6c95123 before-sheets (Setup steps 2, 3, 6 & Calibration)
    if (existsSync(BEFORE_STAGING)) {
      for (const f of readdirSync(BEFORE_STAGING).filter((n) => n.endsWith('.png')).sort()) {
        copyFileSync(join(BEFORE_STAGING, f), join(OUT_DIR, f));
        indexRows.push({
          file: f,
          state: `6c95123 before (${f.replace(/\.png$/, '')})`,
          assertion: 'Pre-WP-18.13d baseline comparison sheet',
          checkIds: 'V70, K90, K91',
        });
      }
    }

    // 1. Admin manifest states x 4 captures (320/1280 x light/dark)
    for (const entry of WP17_MANIFEST) {
      const isDialog = Boolean(entry.isDialog);
      for (const s of SHOTS_FULL) {
        await page.setViewportSize({ width: s.width, height: s.height });
        await navigateToManifestEntry(page, entry, fixtures, s.theme);
        const bg = await prepCleanShot(
          page,
          s.theme,
          isDialog
            ? undefined
            : `${entry.id} [${entry.archetype}] | ${entry.stateLabel} | ${s.width}px ${s.theme} | WP-18.13d`
        );
        const key = `${entry.id}:${s.width}`;
        const prev = themeBgs.get(key) ?? {};
        prev[s.theme] = bg;
        themeBgs.set(key, prev);

        await waitForVideosReady(page);
        const file = `${entry.id}-${s.width}px-${s.theme}.png`;
        const buf = await page.screenshot({ path: join(OUT_DIR, file), fullPage: !isDialog });
        recordAndValidate(
          file,
          buf,
          s.width,
          `${entry.id} (${entry.stateLabel}, ${s.width}px ${s.theme})`,
          entry.assertion,
          `${entry.checkIds.join(', ')}, K90-K100`
        );
      }
      await page.evaluate(() => document.getElementById('wp17-marker-strip')?.remove());
    }

    // 2. Public manifest states x 4 captures
    for (const pub of PUBLIC_STATES) {
      for (const s of SHOTS_FULL) {
        if (pub.viewportsOnly && !pub.viewportsOnly.includes(s.width)) continue;
        await page.setViewportSize({ width: s.width, height: s.height });
        await page.goto(pub.route, { waitUntil: 'load' });
        if (pub.shellAction === 'open-menu') {
          await page.click('#pub-menu-btn');
          await page.locator('#pub-nav-menu[data-open="true"]').waitFor({ state: 'visible', timeout: 3000 });
        }
        const bg = await prepCleanShot(page, s.theme);
        const key = `${pub.id}:${s.width}`;
        const prev = themeBgs.get(key) ?? {};
        prev[s.theme] = bg;
        themeBgs.set(key, prev);

        await waitForVideosReady(page);
        const isOverlay = pub.shellAction === 'open-menu' || (Boolean(pub.shellAction) && s.width < 1024);
        const file = `${pub.id}-${s.width}px-${s.theme}.png`;
        const buf = await page.screenshot({ path: join(OUT_DIR, file), fullPage: !isOverlay });
        recordAndValidate(
          file,
          buf,
          s.width,
          `${pub.id} (${s.width}px ${s.theme})`,
          'Public manifest state (incl. ?view=article vs ?view=structured)',
          'V81, K100'
        );
      }
    }

    // V81/K100 assert dark and light backgrounds differ across every captured state
    for (const [k, pair] of themeBgs.entries()) {
      if (pair.light && pair.dark && pair.light === pair.dark) {
        throw new Error(`[V81/K100] Dark and light body backgrounds are identical on ${k}: ${pair.light}`);
      }
    }

    // 3. WP-18.13d 2x close-ups in BOTH themes
    const ctx2x = await browser.newContext({
      baseURL: new URL(page.url()).origin,
      viewport: { width: 1280, height: 900 },
      deviceScaleFactor: 2,
    });
    const page2x = await ctx2x.newPage();
    await page2x.emulateMedia({ reducedMotion: 'reduce' });
    await ensureAdminLoggedIn(page2x);

    // 3a. Toast 2x close-ups (neutral, success, danger, with action, stack of 3)
    await page2x.goto('/admin', { waitUntil: 'networkidle' });
    const toastSpecs = [
      { id: 'closeup-toast-neutral-action-2x', label: 'Toast neutral + Undo action (2x)', toasts: [{ message: 'Entry is now unlisted.', tone: 'neutral', actionLabel: 'Undo' }] },
      { id: 'closeup-toast-success-2x', label: 'Toast success (2x)', toasts: [{ message: 'Inserted.', tone: 'success' }] },
      { id: 'closeup-toast-danger-2x', label: 'Toast danger persistent (2x)', toasts: [{ message: 'Could not save entry. Try again.', tone: 'danger' }] },
      {
        id: 'closeup-toast-stack-3-2x',
        label: 'Toast stack of 3 (2x)',
        toasts: [
          { message: 'No changes to save.', tone: 'neutral' },
          { message: 'Inserted.', tone: 'success' },
          { message: 'Could not save entry. Try again.', tone: 'danger' },
        ],
      },
    ];
    for (const ts of toastSpecs) {
      for (const theme of ['light', 'dark'] as const) {
        await prepCleanShot(page2x, theme);
        await page2x.evaluate((items) => {
          (window as any).clearAllToasts();
          for (const it of items) (window as any).showToast(it);
        }, ts.toasts);
        await page2x.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const file = `${ts.id}-${theme}.png`;
        await page2x.locator('#lp-toast-region').screenshot({ path: join(OUT_DIR, file) });
        indexRows.push({ file, state: `${ts.label} (${theme})`, assertion: ts.label, checkIds: 'V65, V88, K92, K93' });
      }
    }
    await page2x.evaluate(() => (window as any).clearAllToasts());

    // 3b. Text-button cluster 2x close-ups (rest / hover / focus on real import-review "Leave out")
    await page2x.goto('/admin/import', { waitUntil: 'networkidle' });
    await page2x.fill('#import-paste-area', '# Architecture Note\n\nDocumented design decisions for the edge gateway.\n\n---\n\n# Postgres Advisory Locks\n\nMigrated webhook workers to advisory locks.');
    const reviewTrigger = page2x.locator('#btn-import-review, #btn-generate-plan').first();
    await reviewTrigger.click();
    await Promise.race([
      page2x.locator('#import-step-triage:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 }),
      page2x.locator('#import-step-plan:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 }),
    ]);
    const proceedBtn = page2x.locator('#btn-proceed-triage');
    if (await proceedBtn.isVisible().catch(() => false)) {
      await proceedBtn.click();
    }
    await page2x.locator('#import-step-triage:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    for (const theme of ['light', 'dark'] as const) {
      await prepCleanShot(page2x, theme);
      const cluster = page2x.locator('#triage-card-0 [data-c="ActionBar"], #triage-card-0 .lp-action-bar').first();
      const textBtn = cluster.locator('[data-item-action="leave-out"]').first();
      await cluster.screenshot({ path: join(OUT_DIR, `closeup-text-buttons-rest-2x-${theme}.png`) });
      indexRows.push({ file: `closeup-text-buttons-rest-2x-${theme}.png`, state: `Import-review text-button cluster rest (2x ${theme})`, assertion: 'V66 rest hit box >= 32px on real Leave out cluster', checkIds: 'V66, K94, K105' });
      await textBtn.hover();
      await page2x.waitForTimeout(150);
      await cluster.screenshot({ path: join(OUT_DIR, `closeup-text-buttons-hover-2x-${theme}.png`) });
      indexRows.push({ file: `closeup-text-buttons-hover-2x-${theme}.png`, state: `Import-review text-button cluster hover (2x ${theme})`, assertion: 'V66 tonal hover fill on Leave out', checkIds: 'V66, K94, K105, K136' });
      await page2x.mouse.move(0, 0);
      await page2x.evaluate(() => {
        const el = document.querySelector('#triage-card-0 [data-item-action="include"]') as HTMLElement | null;
        if (el) el.focus();
      });
      await page2x.keyboard.press('Tab');
      await page2x.waitForTimeout(100);
      await cluster.screenshot({ path: join(OUT_DIR, `closeup-text-buttons-focus-2x-${theme}.png`) });
      indexRows.push({ file: `closeup-text-buttons-focus-2x-${theme}.png`, state: `Import-review text-button cluster focus (2x ${theme})`, assertion: 'V66 visible keyboard focus-visible ring on Leave out', checkIds: 'V66, K94, K105, K136' });
    }

    // 3c. Choice radio & checkbox 2x close-ups (selected, unselected, hover, focus)
    await page2x.goto('/admin/setup?step=2', { waitUntil: 'networkidle' });
    for (const theme of ['light', 'dark'] as const) {
      await prepCleanShot(page2x, theme);
      const group = page2x.locator('#wizard-step-2 [data-c="Choice"]').first();
      await group.screenshot({ path: join(OUT_DIR, `closeup-choice-radio-rest-2x-${theme}.png`) });
      indexRows.push({ file: `closeup-choice-radio-rest-2x-${theme}.png`, state: `Choice radio selected/unselected (2x ${theme})`, assertion: 'V70 :has(:checked) radio', checkIds: 'V70, K90' });
      await group.locator('.lp-choice').nth(1).hover();
      await page2x.waitForTimeout(120);
      await group.screenshot({ path: join(OUT_DIR, `closeup-choice-radio-hover-2x-${theme}.png`) });
      indexRows.push({ file: `closeup-choice-radio-hover-2x-${theme}.png`, state: `Choice radio hover (2x ${theme})`, assertion: 'V70 radio hover', checkIds: 'V70, K90' });
      await group.locator('input').nth(1).focus();
      await page2x.waitForTimeout(100);
      await group.screenshot({ path: join(OUT_DIR, `closeup-choice-radio-focus-2x-${theme}.png`) });
      indexRows.push({ file: `closeup-choice-radio-focus-2x-${theme}.png`, state: `Choice radio focus (2x ${theme})`, assertion: 'V70 radio focus ring', checkIds: 'V70, K90' });
    }

    await page2x.goto('/admin/calibration', { waitUntil: 'networkidle' });
    for (const theme of ['light', 'dark'] as const) {
      await prepCleanShot(page2x, theme);
      const group = page2x.locator('[data-c="Choice"]').first();
      await group.screenshot({ path: join(OUT_DIR, `closeup-choice-checkbox-rest-2x-${theme}.png`) });
      indexRows.push({ file: `closeup-choice-checkbox-rest-2x-${theme}.png`, state: `Choice checkbox selected/unselected (2x ${theme})`, assertion: 'V70 :has(:checked) checkbox', checkIds: 'V70, K90' });
      await group.locator('.lp-choice').first().hover();
      await page2x.waitForTimeout(120);
      await group.screenshot({ path: join(OUT_DIR, `closeup-choice-checkbox-hover-2x-${theme}.png`) });
      indexRows.push({ file: `closeup-choice-checkbox-hover-2x-${theme}.png`, state: `Choice checkbox hover (2x ${theme})`, assertion: 'V70 checkbox hover', checkIds: 'V70, K90' });
      await group.locator('input').first().focus();
      await page2x.waitForTimeout(100);
      await group.screenshot({ path: join(OUT_DIR, `closeup-choice-checkbox-focus-2x-${theme}.png`) });
      indexRows.push({ file: `closeup-choice-checkbox-focus-2x-${theme}.png`, state: `Choice checkbox focus (2x ${theme})`, assertion: 'V70 checkbox focus ring', checkIds: 'V70, K90' });
    }

    // 3d. Media dialog 320x568 scrolled to bottom (2x both themes)
    await page2x.setViewportSize({ width: 320, height: 568 });
    await page2x.goto(`/admin/entries/${fixtures.mediaEntryId}`, { waitUntil: 'networkidle' });
    await page2x.click('#ref-fmt-image');
    await page2x.locator('#ref-media-dialog:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
    for (const theme of ['light', 'dark'] as const) {
      await prepCleanShot(page2x, theme);
      await page2x.evaluate(() => {
        const body = document.querySelector('#ref-media-dialog .lp-dialog-body') as HTMLElement | null;
        if (body) body.scrollTop = body.scrollHeight;
      });
      await page2x.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const file = `closeup-media-dialog-320-scrolled-2x-${theme}.png`;
      await page2x.screenshot({ path: join(OUT_DIR, file), fullPage: false });
      indexRows.push({ file, state: `Media dialog 320x568 scrolled to bottom (2x ${theme})`, assertion: 'K99 Decorative image control visible above sticky footer', checkIds: 'K99, I8' });
    }

    // 3e. Launcher over drawer (2x both themes)
    await page2x.setViewportSize({ width: 1280, height: 800 });
    const drawerLauncher = WP17_MANIFEST.find((e) => e.id === 'editor-drawer-launcher')!;
    for (const theme of ['light', 'dark'] as const) {
      await navigateToManifestEntry(page2x, drawerLauncher, fixtures, theme);
      await prepCleanShot(page2x, theme);
      const file = `closeup-launcher-over-drawer-2x-${theme}.png`;
      await page2x.screenshot({ path: join(OUT_DIR, file), fullPage: false });
      indexRows.push({ file, state: `Launcher over editor drawer (2x ${theme})`, assertion: 'V72/K95 launcher (500) sits above drawer (400)', checkIds: 'V72, K95, I12' });
    }

    // 3f. State matrix (2x both themes)
    await page2x.goto('/admin/_gallery', { waitUntil: 'networkidle' });
    for (const theme of ['light', 'dark'] as const) {
      await prepCleanShot(page2x, theme);
      const loc = page2x.locator('#gallery-state-matrix').first();
      if ((await loc.count()) > 0) {
        const file = `state-matrix-2x-${theme}.png`;
        await loc.screenshot({ path: join(OUT_DIR, file) });
        indexRows.push({ file, state: `State Matrix (2x ${theme})`, assertion: 'State matrix all interactive states', checkIds: 'K25, K38' });
      }
    }

    // 3g. WP-18.13e 2x close-ups in both themes: progressive reveal (collapsed, expanded, error, connected), import file-errors stack, Settings > Site
    const wp1813eCloseups: Array<{ id: string; stateId: string; selector: string; label: string; checks: string }> = [
      { id: 'closeup-setup-step3-collapsed-2x', stateId: 'setup-step-3', selector: '#wizard-step-3', label: 'Setup Step 3 progressive reveal (collapsed)', checks: 'V93, K108' },
      { id: 'closeup-setup-step3-expanded-2x', stateId: 'setup-step-3-provider-selected', selector: '#wizard-step-3', label: 'Setup Step 3 progressive reveal (expanded)', checks: 'V93, K108, K109' },
      { id: 'closeup-setup-step3-error-2x', stateId: 'setup-step-3-key-error', selector: '#wizard-step-3', label: 'Setup Step 3 progressive reveal (inline key error)', checks: 'V93, K108' },
      { id: 'closeup-setup-step3-connected-2x', stateId: 'setup-step-3-connected', selector: '#wizard-step-3', label: 'Setup Step 3 progressive reveal (connected)', checks: 'V93, K108' },
      { id: 'closeup-import-file-errors-stack-2x', stateId: 'import-file-errors', selector: '.lp-field-file', label: 'Import file-errors vertical stack (hint above status above errors)', checks: 'V77, K112' },
      { id: 'closeup-settings-site-2x', stateId: 'settings-site', selector: '#settings-module-form', label: 'Settings > Site form', checks: 'K107, K115' },
    ];
    for (const c of wp1813eCloseups) {
      const mEntry = WP17_MANIFEST.find((e) => e.id === c.stateId);
      if (!mEntry) continue;
      for (const theme of ['light', 'dark'] as const) {
        await navigateToManifestEntry(page2x, mEntry, fixtures, theme);
        await prepCleanShot(page2x, theme);
        const loc = page2x.locator(c.selector).first();
        const file = `${c.id}-${theme}.png`;
        await loc.screenshot({ path: join(OUT_DIR, file) });
        indexRows.push({ file, state: `${c.label} (2x ${theme})`, assertion: c.label, checkIds: c.checks });
      }
    }

    await ctx2x.close();

    const idxLines = [
      '# WP-18.13e Setup and Import Journeys Contact Sheets Index',
      '',
      '| File | State | Assertion | Check ID |',
      '| --- | --- | --- | --- |',
      ...indexRows.map((r) => `| \`${r.file}\` | ${r.state} | ${r.assertion} | ${r.checkIds} |`),
      '',
    ];
    writeFileSync(join(OUT_DIR, 'INDEX.md'), idxLines.join('\n'), 'utf8');

    const zipPath = join(process.env.HOME || '~', 'Desktop', 'wp18-13d-contact-sheets.zip');
    execSync(`rm -f "${zipPath}" && cd "${OUT_DIR}" && zip -rq "${zipPath}" .`);
    expect(existsSync(zipPath)).toBe(true);
    console.log(`Captured ${indexRows.length} WP-18.13d contact sheets -> ${zipPath}`);
  });
});
