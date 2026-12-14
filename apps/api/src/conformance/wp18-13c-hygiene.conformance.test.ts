/**
 * WP-18.13c Hygiene & Ratchets Conformance Suite (K84, K85, K86, K87, K89, V83 & I11 self-tests)
 */
import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadConfig } from '@limn/config';
import { InMemoryPortfolioRepository, InMemoryRuntimeSettingsStore } from '@limn/db';
import { createWebApp } from '../../../web/src/app.js';
import { createApp } from '../app.js';
import { encryptSecret, assertSecretsMasterKeyInProduction } from '../settings/secrets.js';
import { RuntimeSettingsService } from '../settings/runtime-settings-service.js';

const ROOT = resolve(import.meta.dirname, '../../../../');

describe('WP-18.13c Hygiene & Ratchets Conformance (K84–K89, V83, I11)', () => {
  it('K84: [RAW-CSRF] reports 0 violations on HEAD and fails when a raw lp_csrf_token access is planted', async () => {
    const mod = await import(resolve(ROOT, 'scripts/verify-ui-guards'));
    const realRes = mod.evaluateUiGuards({ rootDir: ROOT });
    const rawCsrfErrors = realRes.errors.filter((e: string) => e.includes('[RAW-CSRF]'));
    expect(rawCsrfErrors).toEqual([]);

    // Planted-violation self-test in isolated temp workspace
    const tmp = mkdtempSync(join(tmpdir(), 'k84-raw-csrf-'));
    try {
      mkdirSync(join(tmp, 'apps/web/src/client/admin'), { recursive: true });
      mkdirSync(join(tmp, 'docs/audits'), { recursive: true });
      writeFileSync(join(tmp, 'docs/audits/ui-guard-allowlist.json'), JSON.stringify({}));
      writeFileSync(
        join(tmp, 'apps/web/src/client/admin/planted-csrf.ts'),
        `export function bad() { return sessionStorage.getItem('lp_csrf_token'); }\n`
      );
      const plantedRes = mod.evaluateUiGuards({ rootDir: tmp });
      const plantedCsrf = plantedRes.errors.filter((e: string) => e.includes('[RAW-CSRF]'));
      expect(plantedCsrf.length).toBeGreaterThan(0);
      expect(plantedCsrf[0]).toContain('planted-csrf.ts');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('K85: owner-name resolver is the sole source for the public header brand on EVERY public route (/, /about, /work, /writing, /build, /book, 404, /ask/status/:token)', async () => {
    const customOwner = 'Dr. Ada Lovelace K85';
    const repo = new InMemoryPortfolioRepository();
    const { app: webApp } = createWebApp({
      client: repo as any,
      getSettings: () => ({ site: { ownerDisplayName: customOwner } }),
    });

    const routes = [
      { path: '/', expectedStatus: 200 },
      { path: '/about', expectedStatus: 200 },
      { path: '/work', expectedStatus: 200 },
      { path: '/writing', expectedStatus: 200 },
      { path: '/build', expectedStatus: 200 },
      { path: '/book', expectedStatus: 200 },
      { path: '/nonexistent-k85-route', expectedStatus: 404 },
      { path: '/ask/status/nonexistent-token-k85', expectedStatus: 200 },
    ];

    for (const r of routes) {
      const res = await webApp.request(r.path, { headers: { Accept: 'text/html' } });
      expect(res.status, `status on ${r.path}`).toBe(r.expectedStatus);
      const html = await res.text();
      const brandMatch = html.match(/<a[^>]*class="site-brand"[^>]*>([\s\S]*?)<\/a>/);
      expect(brandMatch, `site-brand missing on ${r.path}`).toBeTruthy();
      expect(brandMatch![1], `site-brand on ${r.path}`).toContain(customOwner);
    }
  });

  it('K86: backlog script handles unreleased L-review, released L-review, rejects size M-L, and parses the full plan', async () => {
    const mod = await import(resolve(ROOT, 'scripts/backlog-next'));

    // 1. Whole plan parses cleanly via CLI
    const checkOut = execFileSync('node', [resolve(ROOT, 'scripts/backlog-next'), '--check'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    expect(checkOut).toContain('schema valid');

    // 2. Unreleased L-review item -> "awaiting release by L: WP-x"
    const unreleasedDoc = {
      items: [
        {
          id: 'WP-1',
          title: 'Prereq',
          track: 'core',
          type: 'infra',
          depends_on: [],
          size: 'S',
          expected_minutes: 10,
          gate: 'none',
          acceptance: 'done',
          status: 'done',
        },
        {
          id: 'WP-2',
          title: 'Needs L release',
          track: 'admin',
          type: 'visual',
          depends_on: ['WP-1'],
          size: 'L',
          expected_minutes: 60,
          gate: 'L-review',
          acceptance: 'ok',
          status: 'ready',
        },
      ],
    };
    const r1 = mod.selectNextBacklogItem(unreleasedDoc);
    expect(r1.status).toBe('awaiting-release');
    expect(r1.message).toBe('awaiting release by L: WP-2');

    // 3. Released L-review item -> selectable
    const releasedDoc = {
      items: [
        unreleasedDoc.items[0],
        { ...unreleasedDoc.items[1], release: { by: 'L', block: '2026-12-02' } },
      ],
    };
    const r2 = mod.selectNextBacklogItem(releasedDoc);
    expect(r2.status).toBe('selectable');
    expect(r2.item.id).toBe('WP-2');

    // 4. Size M-L rejected with clear error
    const badSizeDoc = {
      items: [{ ...unreleasedDoc.items[1], size: 'M-L' }],
    };
    const r3 = mod.validateBacklog(badSizeDoc);
    expect(r3.ok).toBe(false);
    expect(r3.errors.some((e: string) => e.includes('invalid size "M-L"'))).toBe(true);
  });

  it('K87: Playwright JSON flake gate detects and fails a planted flaky spec', async () => {
    const mod = await import(resolve(ROOT, 'scripts/check-playwright-flakes'));

    const cleanReport = {
      suites: [
        {
          file: 'wp17-5-audit-calibration-structure.spec.ts',
          specs: [
            {
              title: 'passes cleanly on first try',
              file: 'wp17-5-audit-calibration-structure.spec.ts',
              tests: [{ status: 'expected', results: [{ status: 'passed' }] }],
            },
          ],
        },
      ],
    };
    expect(mod.evaluatePlaywrightFlakes(cleanReport).ok).toBe(true);

    const flakyReport = {
      suites: [
        {
          file: 'planted-flake.spec.ts',
          specs: [
            {
              title: 'fails then passes on retry',
              file: 'planted-flake.spec.ts',
              tests: [
                {
                  status: 'flaky',
                  results: [{ status: 'failed' }, { status: 'passed' }],
                },
              ],
            },
          ],
        },
      ],
    };
    const res = mod.evaluatePlaywrightFlakes(flakyReport, {
      touchedSpecs: new Set(['planted-flake.spec.ts']),
    });
    expect(res.ok).toBe(false);
    expect(res.flaky).toHaveLength(1);
    expect(res.flaky[0].file).toBe('planted-flake.spec.ts');
  });

  it('K89: production boot fails without SECRETS_MASTER_KEY and a rotated key yields "Key invalid" (never 500)', async () => {
    // 1. Production boot fails without SECRETS_MASTER_KEY even if SESSION_SECRET is set
    expect(() =>
      assertSecretsMasterKeyInProduction('', {
        DEPLOYMENT_CLASS: 'production',
        SESSION_SECRET: 'super-secret-session-key-1234567890',
      } as any)
    ).toThrow(/SECRETS_MASTER_KEY/);

    expect(() =>
      loadConfig({
        env: {
          DEPLOYMENT_CLASS: 'production',
          DATABASE_URL: 'postgresql://postgres:pass@localhost:5432/portfolio',
          SESSION_SECRET: 'super-secret-session-key-1234567890',
        },
      })
    ).toThrow(/SECRETS_MASTER_KEY/);

    // 2. Rotated key yields "Key invalid" status in settings & provider test without 500
    const store = new InMemoryRuntimeSettingsStore();
    const oldKey = 'old-master-key-1234567890abcdef';
    const newKey = 'new-rotated-master-key-987654321';
    const ciphertext = encryptSecret('sk-secret-value-for-rotation-test', oldKey);
    await store.set('providers', {
      activeProvider: {
        id: 'openai',
        name: 'OpenAI Compatible',
        label: 'OpenAI Compatible',
        model: 'gpt-4o-mini',
        enabled: true,
        configured: true,
        hasKey: true,
      },
      encryptedApiKey: ciphertext,
    });

    const cfg = loadConfig({ env: { SECRETS_MASTER_KEY: newKey } });
    const service = new RuntimeSettingsService(store, cfg, true);
    await service.ensureHydrated();
    expect(service.state.activeProvider?.status).toBe('Key invalid');
    expect(service.state.activeProvider?.configured).toBe(false);

    // Also verify HTTP GET /api/v1/settings and POST /api/v1/settings/providers/test never 500
    const repo = new InMemoryPortfolioRepository();
    const { app } = createApp(repo, {
      config: cfg,
      settingsStore: store,
      bootstrapAdminToken: 'k89-admin-token',
    });
    const getRes = await app.request('/api/v1/settings', {
      headers: { Authorization: 'Bearer k89-admin-token' },
    });
    expect(getRes.status).toBe(200);
    const getBody = (await getRes.json()) as any;
    expect(getBody.activeProvider?.status).toBe('Key invalid');

    const testRes = await app.request('/api/v1/settings/providers/test', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer k89-admin-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ providerId: 'openai' }),
    });
    expect(testRes.status).toBe(400);
    const testBody = (await testRes.json()) as any;
    expect(testBody.ok).toBe(false);
    expect(testBody.status).toBe('Key invalid');
  });

  it('V83 & I11 planted-violation self-tests fail CI when a new CSS or form-literal violation is introduced', async () => {
    const cssMod = await import(resolve(ROOT, 'scripts/verify-css-architecture'));
    const realCss = cssMod.evaluateCssArchitecture({ rootDir: ROOT });
    expect(realCss.ok, realCss.errors.join('\n')).toBe(true);

    // Planted CSS violation (literal z-index + !important + baked .is-selected)
    const tmpCss = mkdtempSync(join(tmpdir(), 'v83-css-selftest-'));
    try {
      mkdirSync(join(tmpCss, 'packages/ui-admin/src/components/demo'), { recursive: true });
      mkdirSync(join(tmpCss, 'docs/design'), { recursive: true });
      writeFileSync(
        join(tmpCss, 'docs/design/css-baseline.json'),
        JSON.stringify({
          importantAllowlist: [],
          rules: {
            'layer-order-and-wrapping': 0,
            'no-bare-element-outside-base': 0,
            'component-ownership': 0,
            'specificity-and-important': 0,
            'no-baked-is-state': 0,
            'no-literal-z-index': 0,
          },
        })
      );
      writeFileSync(
        join(tmpCss, 'packages/ui-admin/src/components/demo/demo.css'),
        `@layer components { .lp-demo.is-selected a { z-index: 999 !important; } }\n`
      );
      const plantedCss = cssMod.evaluateCssArchitecture({ rootDir: tmpCss });
      expect(plantedCss.ok).toBe(false);
      expect(plantedCss.counts['no-literal-z-index']).toBeGreaterThan(0);
      expect(plantedCss.counts['no-baked-is-state']).toBeGreaterThan(0);
      expect(plantedCss.counts['no-bare-element-outside-base']).toBeGreaterThan(0);
      expect(plantedCss.counts['specificity-and-important']).toBeGreaterThan(0);
    } finally {
      rmSync(tmpCss, { recursive: true, force: true });
    }

    // Planted I11 violation
    const litMod = await import(resolve(ROOT, 'scripts/verify-no-form-literals'));
    const realLit = litMod.evaluateFormLiterals({ rootDir: ROOT });
    expect(realLit.ok, realLit.errors.join('\n')).toBe(true);

    const tmpLit = mkdtempSync(join(tmpdir(), 'i11-lit-selftest-'));
    try {
      mkdirSync(join(tmpLit, 'apps/web/src/pages/admin'), { recursive: true });
      mkdirSync(join(tmpLit, 'docs/design'), { recursive: true });
      writeFileSync(join(tmpLit, 'docs/design/i11-literals-baseline.json'), JSON.stringify({ count: 0 }));
      writeFileSync(
        join(tmpLit, 'apps/web/src/pages/admin/planted.ts'),
        `export const html = '<input type="text" value="Hardcoded Default" />';\n`
      );
      const plantedLit = litMod.evaluateFormLiterals({ rootDir: tmpLit });
      expect(plantedLit.ok).toBe(false);
      expect(plantedLit.count).toBeGreaterThan(0);
    } finally {
      rmSync(tmpLit, { recursive: true, force: true });
    }
  });
});
