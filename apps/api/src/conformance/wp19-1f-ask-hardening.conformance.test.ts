import { describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../app.js';
import { InMemoryPortfolioRepository } from '@living-portfolio/db';
import { AskHardeningService } from '../ask/hardening.js';
import type { AlertPayload, NotificationChannel } from '@living-portfolio/core';

class RecordingNotificationChannel implements NotificationChannel {
  readonly sent: AlertPayload[] = [];
  async send(payload: AlertPayload): Promise<boolean> {
    this.sent.push(payload);
    return true;
  }
}

describe('WP-19.1f Ask Service Hardening Conformance (V134-V137; K161-K168)', () => {
  it('K161 (V134): 6th ask/min returns 429 + Retry-After and counters persist across restart', async () => {
    const cacheDir = mkdtempSync(join(tmpdir(), 'lp-k161-'));
    try {
      const h1 = new AskHardeningService({ cacheDir, asksPerMinute: 5, asksPerHour: 30 });
      const { app: app1 } = createApp(new InMemoryPortfolioRepository(), { signingKey: 'k161-persistent-salt', askHardening: h1 });
      for (let i = 0; i < 5; i++) {
        const res = await app1.request('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
          body: JSON.stringify({ query: `Question number ${i} about architecture?` }),
        });
        expect(res.status).toBeLessThan(500);
        expect(res.status).not.toBe(429);
      }

      // Simulate process restart with a fresh AskHardeningService reading the same cacheDir
      const h2 = new AskHardeningService({ cacheDir, asksPerMinute: 5, asksPerHour: 30 });
      const { app: app2 } = createApp(new InMemoryPortfolioRepository(), { signingKey: 'k161-persistent-salt', askHardening: h2 });
      const sixth = await app2.request('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
        body: JSON.stringify({ query: '6th question after restart?' }),
      });
      expect(sixth.status).toBe(429);
      expect(Number(sixth.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
    } finally {
      rmSync(cacheDir, { recursive: true, force: true });
    }
  });

  it('K162 (V134): daily budget trips -> graceful resting message + Book CTA, zero 5xx', async () => {
    const h = new AskHardeningService({ dailyRequestBudget: 2, asksPerMinute: 20 });
    const { app } = createApp(new InMemoryPortfolioRepository(), { askHardening: h });
    for (let i = 0; i < 2; i++) {
      await app.request('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: `Budget test ${i}` }),
      });
    }
    const third = await app.request('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Over daily budget question' }),
    });
    expect(third.status).toBe(200);
    const data = await third.json();
    expect(data.tier).toBe('resting');
    expect(data.answer).toMatch(/resting/i);
    expect(data.bookingUrl).toContain('/book');
  });

  it('K163 (V134): unpublished and future-dated entries never appear in answers or sources', async () => {
    const repo = new InMemoryPortfolioRepository();
    await repo.createEntry(
      { slug: 'secret-draft', title: 'Secret Draft', profile: 'freeform', view: 'article', visibility: 'private', current_revision_id: null },
      { body_md: 'TOP_SECRET_UNPUBLISHED_MARKER_XYZ', body_hash: 'h1', temporal_level: 'exact', valid_from: '2024-01-01T00:00:00Z', valid_to: null, is_hindsight: false }
    );
    await repo.createEntry(
      { slug: 'future-entry', title: 'Future Entry', profile: 'freeform', view: 'article', visibility: 'public', current_revision_id: null },
      { body_md: 'FUTURE_ONLY_MARKER_2029', body_hash: 'h2', temporal_level: 'exact', valid_from: '2029-06-01T00:00:00Z', valid_to: null, is_hindsight: false }
    );
    const { app } = createApp(repo, { askHardening: new AskHardeningService({ asksPerMinute: 20 }) });
    const res = await app.request('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Tell me about TOP_SECRET_UNPUBLISHED_MARKER_XYZ and FUTURE_ONLY_MARKER_2029', as_of_date: '2026-01-01T00:00:00Z' }),
    });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain('TOP_SECRET_UNPUBLISHED_MARKER_XYZ');
    expect(text).not.toContain('FUTURE_ONLY_MARKER_2029');
    expect(text).not.toContain('secret-draft');
    expect(text).not.toContain('future-entry');
  });

  it('K164 (V134): answer cache hits on repeat and invalidates when content version bumps on publish', async () => {
    const h = new AskHardeningService({ asksPerMinute: 20 });
    const key = h.computeCacheKey({ question: '  How do locks work? ', scope: 'portfolio', asOf: '2026-12-13' });
    h.setCachedAnswer(key, { tier: 'answered', answer: 'Advisory locks.', citations: [] });
    expect(h.getCachedAnswer(key)).toBeTruthy();

    const { app } = createApp(new InMemoryPortfolioRepository(), { askHardening: h });
    const hit = await app.request('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'how do locks work?', as_of_date: '2026-12-13' }),
    });
    const hitData = await hit.json();
    expect(hitData.cached).toBe(true);
    expect(hitData.contentVersion).toBe(1);

    // Publish bumps content version and invalidates cache
    h.bumpContentVersion();
    expect(h.getCachedAnswer(key)).toBeNull();
    expect(h.getContentVersion()).toBe(2);
  });

  it('K165 (V134): signed form token required when enforced, and replay is rejected with 403', async () => {
    const h = new AskHardeningService({ enforceSignedToken: true, asksPerMinute: 20 });
    const { app } = createApp(new InMemoryPortfolioRepository(), { askHardening: h });

    const missing = await app.request('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'No token here' }),
    });
    expect(missing.status).toBe(403);

    const tokRes = await app.request('/api/ask/token');
    const { token } = await tokRes.json();
    expect(token).toBeTruthy();

    const ok = await app.request('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Valid signed token question', form_token: token }),
    });
    expect(ok.status).toBe(200);

    const replay = await app.request('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Replayed token question', form_token: token }),
    });
    expect(replay.status).toBe(403);
  });

  it('K166 & K167 (V136): submissions store client_hash only, retention deletes expired, digest vs immediate notification rules', async () => {
    const channel = new RecordingNotificationChannel();
    const h = new AskHardeningService({ retentionDays: 90, maxNotificationsPerHour: 2, notificationChannel: channel });

    // 1. Anonymous question -> digest only (0 immediate notifications)
    await h.recordSubmission({
      token_hash: 't1',
      scope: 'portfolio',
      entry_id: null,
      as_of: null,
      question: 'Anonymous question',
      answer_ref: null,
      sources: [],
      status: 'no-answer',
      client_hash: 'sha256-salted-hash-only',
      spam_score: 0,
      contact_info: null,
      created_at: new Date(Date.now() - 120 * 86_400_000).toISOString(), // 120d old
    });
    expect(channel.sent.length).toBe(0);
    expect(h.getPendingDigestCount()).toBe(1);

    // 2. Filtered/spam with contact -> never notifies
    await h.recordSubmission({
      token_hash: 't2',
      scope: 'portfolio',
      entry_id: null,
      as_of: null,
      question: 'Buy cheap links',
      answer_ref: null,
      sources: [],
      status: 'filtered',
      client_hash: 'sha256-spam-hash',
      spam_score: 1.0,
      contact_info: 'spam@evil.test',
    });
    expect(channel.sent.length).toBe(0);

    // 3. Contact-bearing legitimate question -> immediate notification
    await h.recordSubmission({
      token_hash: 't3',
      scope: 'portfolio',
      entry_id: null,
      as_of: null,
      question: 'Can we discuss a consulting engagement?',
      answer_ref: null,
      sources: [],
      status: 'answered',
      client_hash: 'sha256-lead-hash',
      spam_score: 0,
      contact_info: 'lead@company.com',
    });
    expect(channel.sent.length).toBe(1);

    // Verify no raw IP stored and retention purge removes the 120-day-old record
    const dump = JSON.stringify(h.listSubmissions());
    expect(dump).not.toMatch(/\b\d{1,3}(?:\.\d{1,3}){3}\b/);
    const purged = h.purgeExpiredSubmissions();
    expect(purged).toBe(1);
    expect(h.listSubmissions().length).toBe(2);
  });

  it('V135 & K168: 20x burst keeps /api/health p95 < 200ms, excess gets 429 + Retry-After, zero 5xx, and async queue returns 202 + status', async () => {
    const h = new AskHardeningService({ asksPerMinute: 5, asksPerHour: 30, maxConcurrency: 4, maxQueueDepth: 24 });
    const { app } = createApp(new InMemoryPortfolioRepository(), { askHardening: h });

    // Async enqueue -> 202 + poll status
    const asyncRes = await app.request('/api/ask?async=1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.1' },
      body: JSON.stringify({ query: 'Async queue test' }),
    });
    expect(asyncRes.status).toBe(202);
    const { token } = await asyncRes.json();
    const statusRes = await app.request(`/api/ask/status/${token}`);
    expect(statusRes.status).toBe(200);
    const statusData = await statusRes.json();
    expect(['pending', 'completed']).toContain(statusData.status);

    // 20x burst + concurrent health probes
    let count429 = 0;
    let count5xx = 0;
    const healthLatencies: number[] = [];
    await Promise.all(
      Array.from({ length: 20 }, async (_, idx) => {
        const res = await app.request('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.99' },
          body: JSON.stringify({ query: `Burst question ${idx}` }),
        });
        if (res.status === 429) {
          expect(Number(res.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
          count429++;
        }
        if (res.status >= 500) count5xx++;

        const t0 = performance.now();
        const hRes = await app.request('/api/health');
        healthLatencies.push(performance.now() - t0);
        expect(hRes.status).toBe(200);
      })
    );
    healthLatencies.sort((a, b) => a - b);
    const p95 = healthLatencies[Math.floor(healthLatencies.length * 0.95)] ?? 0;
    expect(count5xx).toBe(0);
    expect(count429).toBeGreaterThanOrEqual(15); // 5 allowed/min (incl. async), excess -> 429
    expect(p95).toBeLessThan(200);
    console.log(`[WP-19.1f 20x burst] health p95=${p95.toFixed(1)}ms, 429=${count429}/20, 5xx=${count5xx}`);
  });
});
