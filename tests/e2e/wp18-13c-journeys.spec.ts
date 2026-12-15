/**
 * WP-18.13c Real Browser Journeys & I10 Dead-Controls Ratchet (K88, I10)
 */
import { test, expect } from '@playwright/test';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ensureAdminLoggedIn, resetRuntimeSettings, safeGoto, computeTotp, TEST_USERNAME, TEST_PASSWORD, TEST_TOTP_SECRET } from './helpers.js';
import { WP17_MANIFEST, seedManifestFixtures, navigateToManifestEntry } from './wp17-manifest.js';

const ROOT = process.cwd();
const I10_BASELINE_PATH = resolve(ROOT, 'docs/design/i10-dead-controls-baseline.json');

async function waitForHealth(baseUrl: string, timeoutMs = 20000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/healthz`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server at ${baseUrl} did not become healthy within ${timeoutMs}ms`);
}

function startDedicatedServer(port: number, databaseUrl: string): ChildProcess {
  const child = spawn(
    'pnpm',
    ['--filter', '@living-portfolio/api', 'exec', 'tsx', 'src/server.ts'],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        PORT: String(port),
        ENABLE_BUNDLED_WEB: 'true',
        SEED_DEMO: 'true',
        DATABASE_URL: databaseUrl,
        SITE_ORIGIN: `http://127.0.0.1:${port}`,
        ADMIN_ORIGIN: `http://127.0.0.1:${port}`,
        SECRETS_MASTER_KEY: 'k88-test-master-key-at-least-16-chars',
        NO_PROXY: '127.0.0.1,localhost',
        no_proxy: '127.0.0.1,localhost',
      },
      stdio: 'pipe',
    }
  );
  return child;
}

async function stopDedicatedServer(child: ChildProcess): Promise<void> {
  if (!child || child.killed) return;
  await new Promise<void>((resolveStop) => {
    child.once('exit', () => resolveStop());
    child.kill('SIGTERM');
    setTimeout(() => {
      try { child.kill('SIGKILL'); } catch {}
      resolveStop();
    }, 3000);
  });
}

test.describe('WP-18.13c Real Journeys & I10 Ratchet (K88, I10)', () => {
  test.afterAll(async () => {
    await resetRuntimeSettings().catch(() => {});
  });

  test('K88(b): fresh browser context with ONLY session cookie (empty sessionStorage) performs a mutating call via CSRF hydration', async ({
    browser,
    page,
  }) => {
    // 1. Sign in on primary page to obtain the real session cookie
    await ensureAdminLoggedIn(page);
    const allCookies = await page.context().cookies();
    const sessionCookies = allCookies.filter((c) => c.name === 'lp_session');
    expect(sessionCookies.length).toBeGreaterThan(0);

    // 2. Open a completely fresh browser context carrying ONLY the session cookie (no sessionStorage, no CSRF cookie)
    const freshContext = await browser.newContext();
    await freshContext.addCookies(sessionCookies);
    const freshPage = await freshContext.newPage();

    try {
      await safeGoto(freshPage, '/admin/settings/visibility');
      const initialStoredCsrf = await freshPage.evaluate(() => sessionStorage.getItem('lp_csrf_token'));
      expect(initialStoredCsrf).toBeNull();

      // 3. Perform a real mutating call through window.apiClient — must hydrate CSRF from /api/auth/session and succeed
      const mutResult = await freshPage.evaluate(async () => {
        const res = await (window as any).apiClient('/api/settings/visibility', {
          method: 'PATCH',
          body: JSON.stringify({ allowSearchIndexing: true, blockAiCrawlers: true }),
        });
        const body = await res.json().catch(() => ({}));
        return { status: res.status, ok: res.ok, body, hydratedCsrf: Boolean(sessionStorage.getItem('lp_csrf_token')) };
      });
      expect(mutResult.status).toBe(200);
      expect(mutResult.ok).toBe(true);
      expect(mutResult.hydratedCsrf).toBe(true);
    } finally {
      await freshContext.close();
      await resetRuntimeSettings().catch(() => {});
    }
  });

  test('K88(a): real server + Postgres restart journey (Setup writes -> server process restarted -> reload -> values present in Settings)', async ({
    browser,
  }) => {
    const dbUrl = process.env.K88_DATABASE_URL || process.env.DATABASE_URL || '';
    if (!dbUrl) {
      test.skip(
        true,
        'No Postgres DATABASE_URL / K88_DATABASE_URL available in this local environment (runs against real Postgres in CI).'
      );
      return;
    }

    const port = 3198;
    const baseUrl = `http://127.0.0.1:${port}`;
    let server1: ChildProcess | null = null;
    let server2: ChildProcess | null = null;
    const ctx = await browser.newContext();
    const page = await ctx.newPage();

    try {
      // Run migrations on the target Postgres database before booting server #1
      execFileSync('pnpm', ['--filter', '@living-portfolio/db', 'migrate'], {
        cwd: ROOT,
        env: { ...process.env, DATABASE_URL: dbUrl },
        stdio: 'pipe',
      });

      // Boot server process #1 against real Postgres
      server1 = startDedicatedServer(port, dbUrl);
      await waitForHealth(baseUrl);

      // Sign in or complete Step 1 setup on server #1
      await page.goto(`${baseUrl}/admin`);
      if (page.url().includes('/admin/setup')) {
        await page.fill('#setup-username', TEST_USERNAME);
        await page.fill('#setup-password', TEST_PASSWORD);
        await page.fill('#setup-totp-secret', TEST_TOTP_SECRET);
        await page.click('button[type="submit"]');
        await page.locator('#totp-enrolment-container').waitFor({ state: 'visible', timeout: 8000 });
        await page.fill('#confirm-totp-code', computeTotp(TEST_TOTP_SECRET));
        await page.click('#btn-confirm-totp');
        await expect(page.locator('#setup-step1-status')).toBeVisible();
      } else if (page.url().includes('/admin/login')) {
        await page.fill('#login-username', TEST_USERNAME);
        await page.fill('#login-password', TEST_PASSWORD);
        await page.fill('#login-totp', computeTotp(TEST_TOTP_SECRET));
        await page.click('button[type="submit"]');
        await page.waitForURL((u) => u.pathname === '/admin');
      }

      // Write real settings values via the Settings API (same endpoints Setup writes)
      const persistedDest = '/var/backups/k88-real-restart-check';
      const persistedOwner = 'K88 Restart Verified Owner';
      const writeOk = await page.evaluate(
        async ({ dest, owner }) => {
          const r1 = await (window as any).apiClient('/api/settings/backups', {
            method: 'PATCH',
            body: JSON.stringify({ destination: dest }),
          });
          const r2 = await (window as any).apiClient('/api/settings/site', {
            method: 'PATCH',
            body: JSON.stringify({ ownerDisplayName: owner }),
          });
          return r1.ok && r2.ok;
        },
        { dest: persistedDest, owner: persistedOwner }
      );
      expect(writeOk).toBe(true);

      // Kill server process #1 and start fresh server process #2 against the SAME Postgres
      await stopDedicatedServer(server1);
      server1 = null;
      server2 = startDedicatedServer(port, dbUrl);
      await waitForHealth(baseUrl);

      // Reload Settings > Backups and verify the persisted values survived the real process restart
      await page.goto(`${baseUrl}/admin/settings/backups`, { waitUntil: 'networkidle' });
      const readBack = await page.evaluate(async () => {
        const r = await fetch('/api/v1/settings', { credentials: 'same-origin' });
        return r.json();
      });
      expect(readBack.backups?.destination).toBe(persistedDest);
      expect(readBack.site?.ownerDisplayName).toBe(persistedOwner);
    } finally {
      await ctx.close();
      if (server1) await stopDedicatedServer(server1);
      if (server2) await stopDedicatedServer(server2);
    }
  });

  test('I10: no dead controls & no permanently disabled controls across manifest states (ratchet mode)', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    page.on('dialog', (d) => (d.type() === 'beforeunload' ? d.accept() : d.dismiss()).catch(() => {}));
    await resetRuntimeSettings().catch(() => {});
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);

    const offenders: Array<{ state: string; kind: 'dead-control' | 'permanently-disabled'; selector: string; label: string }> = [];
    const seenOffenders = new Set<string>();
    const recordOffender = (o: { state: string; kind: 'dead-control' | 'permanently-disabled'; selector: string; label: string }) => {
      const key = `${o.state}|${o.kind}|${o.label}`;
      if (seenOffenders.has(key)) return;
      seenOffenders.add(key);
      offenders.push(o);
    };

    let stateIdx = 0;
    for (const entry of WP17_MANIFEST) {
      stateIdx++;
      await page.evaluate(() => {
        window.onbeforeunload = null;
        try {
          for (const k of Object.keys(localStorage)) {
            if (k.includes('draft')) localStorage.removeItem(k);
          }
        } catch {}
      }).catch(() => {});
      try {
        await navigateToManifestEntry(page, entry, fixtures);
      } catch {
        await page.waitForTimeout(200);
        await navigateToManifestEntry(page, entry, fixtures);
      }

      // 1. Collect all visible controls (buttons & interactive controls inside main)
      const controls = await page.evaluate(() => {
        const root = document.querySelector('main') || document.body;
        const els = Array.from(root.querySelectorAll<HTMLElement>('button, input[type="submit"], input[type="button"], [role="button"]'));
        return els
          .filter((el) => {
            const rect = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
          })
          .map((el, idx) => ({
            idx,
            id: el.id || '',
            tag: el.tagName.toLowerCase(),
            disabled: (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true',
            alreadySelected:
              el.getAttribute('aria-pressed') === 'true' ||
              el.getAttribute('aria-selected') === 'true' ||
              el.getAttribute('aria-checked') === 'true',
            label: (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || el.id || `btn-${idx}`).trim().slice(0, 60),
            type: el.getAttribute('type') || '',
          }));
      });

      // Flag permanently disabled controls (deduplicated per state+label so repeated list rows stay deterministic across shards)
      for (const ctrl of controls) {
        if (ctrl.disabled) {
          recordOffender({
            state: entry.id,
            kind: 'permanently-disabled',
            selector: ctrl.id ? `#${ctrl.id}` : `${ctrl.tag}[${ctrl.idx}]`,
            label: ctrl.label,
          });
        }
      }

      // 2. Click enabled non-destructive controls (skip Delete/Revoke/Sign out/Remove/Export/Download and already-active tabs)
      const enabledIndices = controls
        .filter((c) => !c.disabled && !c.alreadySelected && !/delete|revoke|sign out|remove|discard|confirm|export|download/i.test(c.label))
        .slice(0, 8);

      const entryUrl = page.url();
      for (const ctrl of enabledIndices) {
        if (page.url() !== entryUrl) {
          await navigateToManifestEntry(page, entry, fixtures);
        }
        let sawNetwork = false;
        const onReq = () => { sawNetwork = true; };
        page.on('request', onReq);

        const before = await page
          .evaluate((target) => {
            const root = document.querySelector('main') || document.body;
            const els = Array.from(root.querySelectorAll<HTMLElement>('button, input[type="submit"], input[type="button"], [role="button"]')).filter((el) => {
              const r = el.getBoundingClientRect();
              const s = getComputedStyle(el);
              return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
            });
            const el = target.id ? document.getElementById(target.id) : els[target.idx];
            if (!el) return null;
            return {
              url: location.href,
              htmlLen: document.body.innerHTML.length,
              textHash: document.body.innerText.length,
              ariaExpanded: el.getAttribute('aria-expanded'),
              ariaPressed: el.getAttribute('aria-pressed'),
              activeId: document.activeElement?.id || document.activeElement?.tagName || '',
              openDialogs: document.querySelectorAll('dialog[open], [role="dialog"]:not([hidden]), .lp-drawer:not([hidden])').length,
            };
          }, ctrl)
          .catch(() => null);

        if (!before) {
          page.off('request', onReq);
          continue;
        }

        const locator = ctrl.id ? page.locator(`#${ctrl.id}`).first() : page.locator('main button, main [role="button"]').nth(ctrl.idx);
        try {
          await locator.click({ timeout: 500, noWaitAfter: true });
          await page.waitForTimeout(60);
        } catch {
          page.off('request', onReq);
          continue;
        }
        page.off('request', onReq);

        const after = await page
          .evaluate((target) => {
            const el = target.id ? document.getElementById(target.id) : null;
            return {
              url: location.href,
              htmlLen: document.body.innerHTML.length,
              textHash: document.body.innerText.length,
              ariaExpanded: el?.getAttribute('aria-expanded') ?? null,
              ariaPressed: el?.getAttribute('aria-pressed') ?? null,
              activeId: document.activeElement?.id || document.activeElement?.tagName || '',
              openDialogs: document.querySelectorAll('dialog[open], [role="dialog"]:not([hidden]), .lp-drawer:not([hidden])').length,
            };
          }, ctrl)
          .catch(() => ({
            url: `${before.url}#navigated`,
            htmlLen: -1,
            textHash: -1,
            ariaExpanded: null,
            ariaPressed: null,
            activeId: '',
            openDialogs: 0,
          }));

        const observableEffect =
          sawNetwork ||
          after.url !== before.url ||
          after.htmlLen !== before.htmlLen ||
          after.textHash !== before.textHash ||
          after.ariaExpanded !== before.ariaExpanded ||
          after.ariaPressed !== before.ariaPressed ||
          after.openDialogs !== before.openDialogs;

        if (!observableEffect) {
          recordOffender({
            state: entry.id,
            kind: 'dead-control',
            selector: ctrl.id ? `#${ctrl.id}` : `${ctrl.tag}[${ctrl.idx}]`,
            label: ctrl.label,
          });
        } else if (after.openDialogs > before.openDialogs) {
          await page.keyboard.press('Escape').catch(() => {});
        }
      }
      if (stateIdx % 10 === 0 || stateIdx === WP17_MANIFEST.length) {
        console.log(`[I10] scanned ${stateIdx}/${WP17_MANIFEST.length} states (${offenders.length} offenders so far)`);
      }
    }

    if (process.env.UPDATE_I10_BASELINE === '1') {
      const baseline = {
        $schema: 'living-portfolio.i10-dead-controls-baseline.v1',
        updated: new Date().toISOString().slice(0, 10),
        note: 'I10 ratchet baseline: dead controls and permanently disabled controls across manifest states; count may only decrease.',
        count: offenders.length,
        firstTenOffenders: offenders.slice(0, 10),
      };
      writeFileSync(I10_BASELINE_PATH, JSON.stringify(baseline, null, 2) + '\n', 'utf8');
      console.log(`[I10] Recorded baseline: ${offenders.length} offender(s).`);
      for (const o of offenders) {
        console.log(`  - [${o.kind}] ${o.state} ${o.selector} ("${o.label}")`);
      }
      return;
    }

    expect(existsSync(I10_BASELINE_PATH), 'docs/design/i10-dead-controls-baseline.json must exist').toBe(true);
    const baseline = JSON.parse(readFileSync(I10_BASELINE_PATH, 'utf8')) as { count: number };
    console.log(`[I10] Measured ${offenders.length} offender(s) (baseline <= ${baseline.count}).`);
    expect(
      offenders.length,
      `I10 dead/permanently-disabled controls (${offenders.length}) exceeded baseline (${baseline.count}):\n` +
        offenders.slice(0, 10).map((o) => `  - [${o.kind}] ${o.state} ${o.selector} "${o.label}"`).join('\n')
    ).toBeLessThanOrEqual(baseline.count);
  });
});
