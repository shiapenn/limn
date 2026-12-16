import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryPortfolioRepository } from '@living-portfolio/db';
import { chunkMarkdown } from '@living-portfolio/core';
import {
  buildStrataTimelineData,
  renderVerticalStrataRailHtml,
  renderEntryDetailPage,
  renderHomePage,
  renderTimelinePage,
  STRATA_DESIGN_SYSTEM_CSS,
  renderStrataDateGlyph,
  renderEntryRow,
} from '@living-portfolio/web';

describe('WP-12.1 Conformance: Strata Timeline Visual Overhaul & Typography Craft', () => {
  let repo: InMemoryPortfolioRepository;

  beforeEach(async () => {
    repo = new InMemoryPortfolioRepository();

    const body1 = `## The goal
Coordinate locks without Redis.

## What I did
We used Postgres advisory locks.

## What got in the way
Connection pooling leaks in PgBouncer.

## The decision
Switched to transaction-scoped locks.

## What happened
p99 latency fell by 40%.

## What I'd tell someone else
Always use transaction-scoped locks with pooling.`;

    // 1. Case study entry (2021)
    const { entry: e1, revision: rev1 } = await repo.createEntry(
      {
        slug: 'distributed-lock-manager',
        title: 'Distributed Lock Manager with Postgres Advisory Locks',
        profile: 'case-study',
        view: 'structured',
        visibility: 'public',
      },
      {
        written_at: '2021-08-10T10:00:00Z',
        valid_from: '2021-08-01T00:00:00Z',
        body_md: body1,
      }
    );

    // Save spans and annotations
    const rawSpans = chunkMarkdown(rev1.id, body1, { targetTokens: 40, maxTokens: 80 });
    const spans = await repo.saveSpans(rawSpans);

    if (spans.length > 0) {
      await repo.saveAnnotation({
        span_id: spans[0].id,
        role: 'goal',
        profile: 'case-study',
        source: 'owner',
        status: 'accepted',
        confidence: 1.0,
      });
      if (spans[1]) {
        await repo.saveAnnotation({
          span_id: spans[1].id,
          role: 'approach',
          profile: 'case-study',
          source: 'owner',
          status: 'accepted',
          confidence: 1.0,
        });
      }
    }

    // Save facets for L1/L2 qualification
    await repo.saveFacet({
      entry_id: e1.id,
      revision_id: rev1.id,
      key: 'database',
      value: 'PostgreSQL',
      source: 'owner',
      status: 'confirmed',
      confidence: 1.0,
    });

    await repo.saveClaim({
      revision_id: rev1.id,
      text: 'Transaction-scoped advisory locks prevent connection leakages in PgBouncer.',
      kind: 'decision',
      outcome_status: 'worked',
      source: 'owner',
      status: 'accepted',
    });

    // 2. Writing entry (2024)
    await repo.createEntry(
      {
        slug: 'stream-processing-architecture',
        title: 'Stream Processing Architecture Decision',
        profile: 'research-note',
        view: 'article',
        visibility: 'public',
      },
      {
        written_at: '2024-03-20T10:00:00Z',
        valid_from: '2024-03-01T00:00:00Z',
        body_md: 'Evaluated Kafka vs RabbitMQ for transactional outbox dispatching.',
      }
    );

    // 3. Build entry (2025)
    await repo.createEntry(
      {
        slug: 'designing-strata-timeline',
        title: 'Designing Strata Timeline: Time as Geology',
        profile: 'build',
        view: 'structured',
        visibility: 'public',
      },
      {
        written_at: '2025-07-15T12:00:00Z',
        valid_from: '2025-07-01T00:00:00Z',
        body_md: 'Strata timeline visualization with real continuous time axis.',
      }
    );
  });

  describe('20261020-UI-05 / WP-19.1c: Vertical Strata <ol> (Time Rhythm, Section Shapes, Viewing Layer, Keyboard)', () => {
    it('1. Vertical rhythm encodes time gaps with >=6-month dashed spine labels', async () => {
      const data = await buildStrataTimelineData(repo as any);
      const html = renderVerticalStrataRailHtml(data, '/');

      expect(html).toContain('data-ym="2021-08"');
      expect(html).toContain('data-ym="2024-03"');
      expect(html).toContain('data-ym="2025-07"');
      expect(html).toContain('pub-strata-gap');
      expect(html).toContain('data-gap-months=');
    });

    it('2. Section is encoded by data-section and editorial meta text (ADR-029)', async () => {
      const data = await buildStrataTimelineData(repo as any);
      const html = renderVerticalStrataRailHtml(data, '/');

      expect(html).toContain('data-section="work"');
      expect(html).toContain('Work, ');
      expect(html).toContain('data-section="writing"');
      expect(html).toContain('Writing, ');
      expect(html).toContain('data-section="build"');
      expect(html).toContain('Build, ');
    });

    it('3. Spacing tiers use tokenized classes with zero inline style attributes', async () => {
      const data = await buildStrataTimelineData(repo as any);
      const html = renderVerticalStrataRailHtml(data, '/');

      expect(html).toMatch(/pub-strata-gap-(16|24|32|40|48|64|80|96|112|120)/);
      expect(html).not.toContain('style="');
    });

    it('4. Historical as_of highlights the reading layer and blurs future entries (ADR-029)', async () => {
      const data = await buildStrataTimelineData(repo as any, '2024-03-15T00:00:00Z');
      const html = renderVerticalStrataRailHtml(data, '/');

      expect(html).toContain('Writing, Mar 2024, reading');
      expect(html).toContain('data-viewing="true"');
      expect(html).toContain('data-reading="true"');
      expect(html).toContain('data-future="true"');
    });

    it('5. Keyboard navigation in Time rail supports ArrowUp/ArrowDown/Home/End/Enter', async () => {
      const html = await renderTimelinePage(repo as any);

      expect(html).toContain("e.key === 'ArrowDown'");
      expect(html).toContain("e.key === 'ArrowUp'");
      expect(html).toContain("e.key === 'Home'");
      expect(html).toContain("e.key === 'End'");
      expect(html).toContain("e.key === 'Enter'");
    });
  });

  describe('20261020-UI-08: Active Role Styling, Text-First Claims & Consistent Spacing', () => {
    it('1. Role classes (.role-marker, .role-goal to .role-lesson) are applied in structured view without inline border overrides', async () => {
      const res = await renderEntryDetailPage(repo as any, 'distributed-lock-manager', 'structured');
      expect(res.status).toBe(200);

      // Role section classes
      expect(res.html).toContain('class="role-section role-goal"');
      expect(res.html).toContain('class="role-section role-approach"');

      // Role marker headings
      expect(res.html).toContain('class="role-marker role-goal"');
      expect(res.html).toContain('The goal</h2>');

      // No inline border-left overrides
      expect(res.html).not.toMatch(/style="[^"]*border-left:\s*3px solid var\(--role-/);
    });

    it('2. Claim items render text-first without card grid boxes (§12.1)', async () => {
      const res = await renderEntryDetailPage(repo as any, 'distributed-lock-manager');
      expect(res.status).toBe(200);

      expect(res.html).toContain('class="claim-item"');
      expect(res.html).toContain('class="claim-meta"');
      expect(res.html).toContain('class="claim-text"');
      expect(res.html).toContain('Transaction-scoped advisory locks prevent connection leakages in PgBouncer.');

      // No inline card box styling
      expect(res.html).not.toMatch(/style="margin-bottom:8px;padding:8px;border:1px solid var\(--rule\);background:var\(--surface-raised\)"/);
    });

    it('3. Spacing rhythm uses standardized tokens across entry header, context strip, and rail', async () => {
      const res = await renderEntryDetailPage(repo as any, 'distributed-lock-manager');
      expect(res.status).toBe(200);

      // Tokenized classes replace inline style= attributes (zero inline styles)
      expect(res.html).toContain('class="pub-header-rule pub-mb-md"');
      expect(res.html).toContain('class="entry-date-line tabular-nums');
      expect(res.html).toContain('class="pub-section pub-mt-md"');
      expect(res.html).not.toMatch(/\sstyle="/);
    });
  });

  describe('20261020-UI-09: Typography Craft, Tabular Numerals, Text-Wrap, and Differentiation Device', () => {
    it('1. Tabular numerals are enforced in CSS and applied to chronological rows and timeline', () => {
      expect(STRATA_DESIGN_SYSTEM_CSS).toContain('font-variant-numeric: tabular-nums');
      expect(STRATA_DESIGN_SYSTEM_CSS).toContain('.tabular-nums');
      expect(STRATA_DESIGN_SYSTEM_CSS).toContain('.strata-band');
      expect(STRATA_DESIGN_SYSTEM_CSS).toContain('.entry-meta');
    });

    it('2. Text-wrap balance is enforced on headings and pretty on body text', () => {
      expect(STRATA_DESIGN_SYSTEM_CSS).toContain('text-wrap: balance');
      expect(STRATA_DESIGN_SYSTEM_CSS).toContain('text-wrap: pretty');
    });

    it('3. Optical alignment includes hanging punctuation and rail alignment', () => {
      expect(STRATA_DESIGN_SYSTEM_CSS).toContain('hanging-punctuation: first allow-end');
      expect(STRATA_DESIGN_SYSTEM_CSS).toContain('::selection');
      expect(STRATA_DESIGN_SYSTEM_CSS).toContain('background-color: var(--accent)');
    });

    it('4. Differentiation device renders two-layer strata date glyph beside textual dates', async () => {
      const res = await renderEntryDetailPage(repo as any, 'distributed-lock-manager');
      expect(res.status).toBe(200);

      expect(res.html).toContain('class="strata-date-glyph');
      expect(res.html).toContain('class="strata-glyph-layer happened-layer"');
      expect(res.html).toContain('class="strata-glyph-layer written-layer');

      // Standalone helper verification
      const glyph = renderStrataDateGlyph('2021-08-01', '2026-02-10', true);
      expect(glyph).toContain('is-hindsight');
      expect(glyph).toContain('written-layer shifted');

      const concurrentGlyph = renderStrataDateGlyph('2024-03-01', '2024-03-01', false);
      expect(concurrentGlyph).not.toContain('is-hindsight');
      expect(concurrentGlyph).not.toContain('shifted');
    });

    it('5. Micro-transitions answer actions and respect prefers-reduced-motion', () => {
      expect(STRATA_DESIGN_SYSTEM_CSS).toContain('transition: transform var(--lp-motion-duration-fast)');
      expect(STRATA_DESIGN_SYSTEM_CSS).toContain('transition: left var(--lp-motion-duration-base)');
      expect(STRATA_DESIGN_SYSTEM_CSS).toContain('@media (prefers-reduced-motion: reduce)');
      expect(STRATA_DESIGN_SYSTEM_CSS).toContain('animation-duration: var(--lp-motion-duration-0) !important');
      expect(STRATA_DESIGN_SYSTEM_CSS).toContain('transition-duration: var(--lp-motion-duration-0) !important');
    });
  });
});
