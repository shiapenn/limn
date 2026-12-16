import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  InMemoryPortfolioRepository,
  loadSampleContent,
  clearSampleContent,
  SAMPLE_ENTRIES,
  SAMPLE_SUGGESTED_PROMPTS,
} from '@living-portfolio/db';
import { createApp } from '../app.js';

const ROOT = resolve(process.cwd(), '../..');

describe('WP-19.4a: Motion contract, shape tokens, sample content (V133) & parity registry', () => {
  it('K182: motion.json defines full duration ladder (300..900ms), settle easing, distances, blurs, scale, shapes & reel physics', () => {
    const motion = JSON.parse(readFileSync(resolve(ROOT, 'docs/design/contract/motion.json'), 'utf8'));
    const ms = motion.durations.map((d: any) => d.ms);
    expect(ms).toEqual([300, 350, 450, 500, 600, 700, 800, 900]);
    expect(motion.easing.settle.value).toBe('cubic-bezier(0.2, 0.75, 0.15, 1)');
    expect(motion.distances.nudge.px).toBe(4);
    expect(motion.distances.rise.px).toBe(10);
    expect(motion.distances.panel.px).toBe(24);
    expect(motion.blur.future.px).toBe(0.7);
    expect(motion.blur.travel.px).toBe(8);
    expect(motion.blur.echo.px).toBe(9);
    expect(motion.scale.travel.value).toBe(0.965);
    expect(motion.reelPhysics.springDamping).toBe(10.5);
    expect(motion.reelPhysics.dragDamping).toBe(20);
    expect(motion.reelPhysics.wheelSpeed).toBe(0.6);
    expect(Object.keys(motion.shapes).length).toBeGreaterThanOrEqual(9);

    const publicCss = readFileSync(resolve(ROOT, 'packages/design-tokens/src/public.css'), 'utf8');
    expect(publicCss).toContain('--pub-motion-duration-600');
    expect(publicCss).toContain('--pub-motion-easing-settle');
    expect(publicCss).toContain('--pub-radius-toggle-rest');
    expect(publicCss).toContain('--pub-radius-toggle-hover');
    expect(publicCss).toContain('--pub-radius-bubble-visitor');
    expect(publicCss).toContain('--pub-radius-bubble-reply');
  });

  it('K183: sample content covers all 5 reference entries, years 2021..2026, >12-month gap, 3 suggested prompts, and is reversible (V133)', async () => {
    const repo = new InMemoryPortfolioRepository();
    // Seed an owner entry that must NEVER be deleted by clearSampleContent
    await repo.createEntry(
      { slug: 'owner-private-entry', title: 'Owner Entry', profile: 'essay', view: 'article', visibility: 'public', current_revision_id: null },
      { body_md: 'Owner content.', body_hash: 'owner-hash', written_at: '2026-01-01T00:00:00Z', valid_from: '2026-01-01T00:00:00Z', valid_to: null, temporal_level: 'exact', is_hindsight: false }
    );

    const loaded = await loadSampleContent(repo);
    expect(loaded.created).toBe(SAMPLE_ENTRIES.length);
    expect(loaded.suggestedPrompts).toEqual(SAMPLE_SUGGESTED_PROMPTS);
    expect(loaded.suggestedPrompts.length).toBe(3);

    // Every year 2021..2026 represented
    const years = new Set(SAMPLE_ENTRIES.map((e) => Number(e.valid_from.slice(0, 4))));
    for (const y of [2021, 2022, 2023, 2024, 2025, 2026]) {
      expect(years.has(y), `Year ${y} represented in sample entries`).toBe(true);
    }

    // At least one calendar gap > 12 months
    const months = SAMPLE_ENTRIES.map((e) => Number(e.valid_from.slice(0, 4)) * 12 + (Number(e.valid_from.slice(5, 7)) - 1)).sort((a, b) => a - b);
    let maxGap = 0;
    for (let i = 1; i < months.length; i++) maxGap = Math.max(maxGap, months[i] - months[i - 1]);
    expect(maxGap).toBeGreaterThan(12);

    // Idempotent second load creates 0 duplicates
    const second = await loadSampleContent(repo);
    expect(second.created).toBe(0);
    expect(second.skipped).toBe(SAMPLE_ENTRIES.length);

    // Reversible clear removes all sample entries and leaves owner entry intact
    const cleared = await clearSampleContent(repo);
    expect(cleared.deleted).toBe(SAMPLE_ENTRIES.length);
    const remaining = await repo.listEntries({ visibility: ['public', 'unlisted', 'private'] });
    expect(remaining.map((e) => e.slug)).toEqual(['owner-private-entry']);
  });

  it('K184: /api/admin/sample/load and /clear enforce owner auth (401 unauthenticated)', async () => {
    const repo = new InMemoryPortfolioRepository();
    const { app } = createApp(repo);
    const resLoad = await app.request('/api/admin/sample/load', { method: 'POST' });
    expect(resLoad.status).toBe(401);
    const resClear = await app.request('/api/admin/sample/clear', { method: 'POST' });
    expect(resClear.status).toBe(401);
  });

  it('K185: parity-deviations.json starts empty and reference-goldens.json records all core and extended parity states with nonCoverage documented', () => {
    const deviations = JSON.parse(readFileSync(resolve(ROOT, 'docs/design/parity-deviations.json'), 'utf8'));
    expect(Array.isArray(deviations.deviations)).toBe(true);
    expect(deviations.deviations.length).toBe(0);

    const goldensPath = resolve(ROOT, 'tests/parity/reference-goldens.json');
    expect(existsSync(goldensPath)).toBe(true);
    const goldens = JSON.parse(readFileSync(goldensPath, 'utf8'));
    const stateKeys = Object.keys(goldens.states);
    expect(stateKeys.length).toBeGreaterThanOrEqual(28);
    expect(stateKeys).toEqual(expect.arrayContaining([
      'closed-1440-light',
      'rail-open-1440-light',
      'both-open-1440-light',
      'ask-open-1440-light',
      'past-rail-open-1440-light',
      'past-rail-closed-1440-light',
      'closed-1440-dark',
      'closed-320-light',
      'narrow-menu-open-320-light',
      'bottom-sheet-rail-320-light',
      'past-rail-closed-320-light',
      'bottom-sheet-ask-320-light',
      'closed-320-dark',
      'closed-900-light',
      'closed-901-light',
      'closed-1180-light',
      'closed-1181-light',
      'closed-1920-light',
    ]));
    expect(existsSync(resolve(ROOT, 'tests/parity/element-map.json'))).toBe(true);
    expect(goldens.frameStripTimingsMs).toEqual([0, 50, 100, 150, 250, 400, 600, 900]);
    expect(goldens.nonCoverage.length).toBeGreaterThanOrEqual(2);
  });
});
