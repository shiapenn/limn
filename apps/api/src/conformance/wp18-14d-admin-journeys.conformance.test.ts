import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createApp } from '../app.js';
import { mountBundledWeb } from '../adapter/bundled-web.js';
import { InMemoryPortfolioRepository } from '@living-portfolio/db';
import { BudgetGovernor } from '@living-portfolio/ai';
import { base32ToHex } from '../auth/totp.js';
import { computeTotpCode } from '../auth/security.js';
// @ts-ignore
import { checkSnapshotAge } from '../../../../scripts/refresh-models';

const ROOT = resolve(import.meta.dirname, '../../../..');

describe('WP-18.14d Admin Journeys Conformance (V113-V124; K150-K160)', () => {
  it('K150 (V113): POST /api/auth/setup never returns hex totpSecret; setup HTML has no Setup Completed banner', async () => {
    const { app } = createApp(new InMemoryPortfolioRepository(), { bundledWeb: true, bundledWebAdapter: mountBundledWeb });
    const res = await app.request('/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', password: 'StrongPassword123!' }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.totpSecret).toBeUndefined();
    expect(data.totpSecretBase32).toMatch(/^[A-Z2-7]{32}$/);

    const htmlRes = await app.request('/admin/setup');
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get('cache-control')).toContain('no-store');
    const html = await htmlRes.text();
    expect(html).not.toContain('Setup Completed!');
    expect(html).not.toContain('TOTP secret hex');
    expect(html).toContain('id="setup-step1-status"');
  });

  it('K151 (V114): Terminal setup returns 409 on re-POST and 302 /admin/today on GET /admin/setup after completion', async () => {
    const { app } = createApp(new InMemoryPortfolioRepository(), { bundledWeb: true, bundledWebAdapter: mountBundledWeb });
    const setupRes = await app.request('/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', password: 'StrongPassword123!' }),
    });
    const setupData = await setupRes.json();
    const code = computeTotpCode(base32ToHex(setupData.totpSecretBase32));
    const confirmRes = await app.request('/api/auth/totp/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    expect(confirmRes.status).toBe(200);
    const cookie = (confirmRes.headers.get('set-cookie') || '').split(';')[0];
    const confirmData = await confirmRes.json();

    // Second setup / confirm returns 409
    const reSetup = await app.request('/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner2', password: 'StrongPassword123!' }),
    });
    expect(reSetup.status).toBe(409);
    const reConfirm = await app.request('/api/auth/totp/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    expect(reConfirm.status).toBe(409);

    // Complete wizard via PATCH /api/settings
    const completeRes = await app.request('/api/settings', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': confirmData.csrfToken,
      },
      body: JSON.stringify({ setupWizardCompleted: true }),
    });
    expect(completeRes.status).toBe(200);

    // GET /admin/setup now redirects 302 to /admin/today with Cache-Control: no-store
    const afterRes = await app.request('/admin/setup', { headers: { Cookie: cookie } });
    expect(afterRes.status).toBe(302);
    expect(afterRes.headers.get('location')).toBe('/admin/today');
    expect(afterRes.headers.get('cache-control')).toContain('no-store');
  });

  it('K152 (V115): Providers come from contract, live-list mock returns models, and snapshot age guard works', async () => {
    const flowSrc = readFileSync(resolve(ROOT, 'apps/web/src/patterns/provider-flow.ts'), 'utf8');
    expect(flowSrc).not.toContain('gpt-4o-mini');
    expect(flowSrc).not.toContain('claude-3-5-haiku-latest');
    expect(flowSrc).toContain('providers.json');
    expect(flowSrc).toContain('models-snapshot.json');

    const fresh = checkSnapshotAge(resolve(ROOT, 'docs/design/contract/models-snapshot.json'), new Date('2026-12-13T00:00:00Z'));
    expect(fresh.ok).toBe(true);
    const stale = checkSnapshotAge(resolve(ROOT, 'docs/design/contract/models-snapshot.json'), new Date('2027-06-01T00:00:00Z'));
    expect(stale.ok).toBe(false);

    const mockFetch = async () =>
      new Response(JSON.stringify({ data: [{ id: 'gpt-live-1' }, { id: 'gpt-live-2' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    const { app } = createApp(new InMemoryPortfolioRepository(), {
      bundledWeb: true, bundledWebAdapter: mountBundledWeb,
      providerTestFetch: mockFetch as any,
    });
    const setupRes = await app.request('/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', password: 'StrongPassword123!' }),
    });
    const setupData = await setupRes.json();
    const confirmRes = await app.request('/api/auth/totp/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: computeTotpCode(base32ToHex(setupData.totpSecretBase32)) }),
    });
    const cookie = (confirmRes.headers.get('set-cookie') || '').split(';')[0];
    const { csrfToken } = await confirmRes.json();

    const liveRes = await app.request('/api/settings/providers/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ provider: 'openai', apiKey: 'sk-test-live' }),
    });
    expect(liveRes.status).toBe(200);
    const liveData = await liveRes.json();
    expect(liveData.source).toBe('live');
    expect(liveData.models).toEqual(['gpt-live-1', 'gpt-live-2']);
  });

  it('K156 (V119c) & K157 (V121): /admin/entries/import 200, /admin/import 301, H1 stripped, double-submit 409', async () => {
    const { app } = createApp(new InMemoryPortfolioRepository(), { bundledWeb: true, bundledWebAdapter: mountBundledWeb });
    const setupRes = await app.request('/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', password: 'StrongPassword123!' }),
    });
    const setupData = await setupRes.json();
    const confirmRes = await app.request('/api/auth/totp/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: computeTotpCode(base32ToHex(setupData.totpSecretBase32)) }),
    });
    const cookie = (confirmRes.headers.get('set-cookie') || '').split(';')[0];
    const { csrfToken } = await confirmRes.json();

    const oldRes = await app.request('/admin/import', { headers: { Cookie: cookie } });
    expect(oldRes.status).toBe(301);
    expect(oldRes.headers.get('location')).toBe('/admin/entries/import');

    const newRes = await app.request('/admin/entries/import', { headers: { Cookie: cookie } });
    expect(newRes.status).toBe(200);

    const histRes = await app.request('/admin/entries/demo-id/history', { headers: { Cookie: cookie } });
    expect(histRes.status).toBe(302);
    expect(histRes.headers.get('location')).toBe('/admin/entries/demo-id?panel=history');

    const jobId = 'imp-oneshot-test-1';
    const batch1 = await app.request('/api/import/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({
        jobId,
        items: [{ slug: 'audit-2026', title: 'Payment Audit', body_md: '# Payment Audit\n\nBody content here.' }],
      }),
    });
    expect(batch1.status).toBe(201);
    const b1Data = await batch1.json();
    expect(b1Data.entries[0].revision.body_md).toBe('Body content here.');

    const batch2 = await app.request('/api/import/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({
        jobId,
        items: [{ slug: 'audit-2026-dup', title: 'Payment Audit', body_md: 'Duplicate attempt' }],
      }),
    });
    expect(batch2.status).toBe(409);
  });
});
