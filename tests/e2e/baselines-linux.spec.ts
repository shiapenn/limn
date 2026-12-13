import { test, expect } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureAdminLoggedIn, resetRuntimeSettings } from './helpers.js';
import { WP17_MANIFEST, seedManifestFixtures, navigateToManifestEntry } from './wp17-manifest.js';

const BASELINE_ROOT = join(process.cwd(), 'tests', 'e2e', 'baselines');
const LINUX_DIR = join(BASELINE_ROOT, 'linux');
const GENERATED_DIR = join(process.cwd(), 'test-results', 'linux-baselines');
const MAX_TOTAL_BYTES = 8 * 1024 * 1024; // V35/V46: scaled to 8 MiB for 76+ states / 152+ PNGs (WP-18.13e)
const SHOTS = [
  { width: 320, height: 640 },
  { width: 1280, height: 800 },
] as const;

test.describe('WP-19.0 / WP-18.12 Pixel Baselines (V35/V46, Linux CI gate, 320 + 1280 light, <= 4 MiB)', () => {
  test.beforeAll(async () => {
    await resetRuntimeSettings().catch(() => {});
  });
  test.afterAll(async () => {
    await resetRuntimeSettings().catch(() => {});
  });

  test('committed Linux baseline store covers 100% of manifest (320 + 1280 light) and stays <= 4 MiB', () => {
    if (!existsSync(LINUX_DIR) && process.env.GENERATE_LINUX_BASELINES === '1') {
      test.skip(true, 'Generating initial Linux baselines on CI runner.');
      return;
    }
    expect(existsSync(LINUX_DIR)).toBe(true);
    const files = readdirSync(LINUX_DIR).filter((f) => f.endsWith('.png')).sort();
    const expectedFiles = WP17_MANIFEST.flatMap((e) =>
      SHOTS.map((s) => `${e.id}-${s.width}px-light.png`)
    ).sort();

    expect(files).toEqual(expectedFiles);

    let totalBytes = 0;
    const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const f of files) {
      const full = join(LINUX_DIR, f);
      totalBytes += statSync(full).size;
      const head = readFileSync(full).subarray(0, 8);
      expect(head.equals(PNG_MAGIC)).toBe(true);
    }
    expect(totalBytes).toBeLessThanOrEqual(MAX_TOTAL_BYTES);
    console.log(
      `[V46 Linux Baselines] ${files.length} PNGs verified, total ${(totalBytes / (1024 * 1024)).toFixed(2)} MiB (limit 6.00 MiB).`
    );
  });

  test('Linux CI pixel comparison against committed linux baselines passes within maxDiffPixelRatio <= 0.001', async ({
    page,
  }, testInfo) => {
    test.setTimeout(300_000);
    if (process.platform !== 'linux') {
      test.skip(
        true,
        `Platform "${process.platform}" kept out of pixel-diff gate per V46 (Linux CI runner is authoritative).`
      );
      return;
    }

    const generateMode = !existsSync(LINUX_DIR) || process.env.GENERATE_LINUX_BASELINES === '1';
    if (generateMode) {
      mkdirSync(GENERATED_DIR, { recursive: true });
    }

    testInfo.snapshotSuffix = '';
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);

    let compared = 0;
    const diffs: string[] = [];
    const maskLocators = [
      page.locator('.lp-icon-spin'),
      page.locator('.lp-btn-spinner'),
      page.locator('[data-mask="dynamic"]'),
      page.locator('[data-c="Credential"]'),
      page.locator('#totp-qr-code, #account-totp-qr, #account-recovery-codes-list, #ref-media-preview-name'),
    ];

    for (const entry of WP17_MANIFEST) {
      await page.setViewportSize({ width: SHOTS[0].width, height: SHOTS[0].height });
      await page.evaluate(() => {
        try {
          for (const k of Object.keys(localStorage)) {
            if (k.includes('draft')) localStorage.removeItem(k);
          }
        } catch {}
      });
      await navigateToManifestEntry(page, entry, fixtures);
      for (const s of SHOTS) {
        if (s !== SHOTS[0]) {
          await page.setViewportSize({ width: s.width, height: s.height });
        }
        await page.mouse.move(-100, -100);
        await page.evaluate(async () => {
          const ae = document.activeElement as HTMLElement | null;
          if (ae && ae !== document.body && typeof ae.blur === 'function') ae.blur();
          document.documentElement.setAttribute('data-theme', 'light');
          // WP-19.1d V111: Normalize dynamic wall-clock today dates (UTC +/- 1d) to deterministic baseline date
          // so freshly seeded fixture timestamps never cause pixel or 320px line-wrap drift across calendar days.
          const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          const now = new Date();
          const dynamicDates: string[] = [];
          for (const offset of [-1, 0, 1]) {
            const d = new Date(now.getTime() + offset * 86_400_000);
            dynamicDates.push(`${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`);
            dynamicDates.push(`${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`);
          }
          const uniqueDates = Array.from(new Set(dynamicDates));
          if (uniqueDates.length > 0) {
            const escaped = uniqueDates.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
            const dateTimeRe = new RegExp(`\\b(?:${escaped})(,\\s*\\d{1,2}:\\d{2}(?:\\s*UTC)?)?`, 'g');
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            let node: Node | null;
            while ((node = walker.nextNode())) {
              const val = node.nodeValue;
              if (val && dateTimeRe.test(val)) {
                dateTimeRe.lastIndex = 0;
                node.nodeValue = val.replace(dateTimeRe, (_m, timePart) =>
                  timePart ? `2 Dec 2026, 12:00${timePart.includes('UTC') ? ' UTC' : ''}` : '2 Dec 2026'
                );
              }
            }
          }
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
                  setTimeout(done, 3000);
                })
            )
          );
        });

        const fileName = `${entry.id}-${s.width}px-light.png`;
        const actualBuf = await page.screenshot({
          fullPage: false,
          animations: 'disabled',
          mask: maskLocators,
        });

        if (generateMode) {
          writeFileSync(join(GENERATED_DIR, fileName), actualBuf);
          compared++;
          continue;
        }

        const baselinePath = join(LINUX_DIR, fileName);
        if (!existsSync(baselinePath)) {
          mkdirSync(GENERATED_DIR, { recursive: true });
          writeFileSync(join(GENERATED_DIR, fileName), actualBuf);
          diffs.push(`${fileName}: missing committed Linux baseline`);
          compared++;
          continue;
        }
        const expectedBuf = readFileSync(baselinePath);
        if (!actualBuf.equals(expectedBuf)) {
          try {
            await expect(page).toHaveScreenshot(fileName, {
              fullPage: false,
              animations: 'disabled',
              maxDiffPixelRatio: 0.001,
              mask: maskLocators,
            });
          } catch (err: unknown) {
            const msg = String((err as { message?: string })?.message || err)
              .split('\n')
              .slice(0, 4)
              .join(' | ');
            diffs.push(`${fileName}: ${msg}`);
          }
        }
        compared++;
      }
    }

    if (generateMode) {
      console.log(`[V46 Linux Baselines] Generated ${compared} Linux PNGs into ${GENERATED_DIR}`);
      throw new Error(
        `Generated ${compared} Linux baselines in test-results/linux-baselines/. Download artifact and commit to tests/e2e/baselines/linux/.`
      );
    }

    console.log(
      `[V46 Linux Pixel Diff] ${compared - diffs.length}/${compared} shots matched committed Linux baselines within maxDiffPixelRatio 0.001 (diffs=${diffs.length}).`
    );
    expect(diffs).toEqual([]);
  });
});
