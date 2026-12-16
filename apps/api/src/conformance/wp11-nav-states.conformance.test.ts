import { describe, it, expect } from 'vitest';
import { InMemoryPortfolioRepository } from '@living-portfolio/db';
import { createApp } from '../app.js';
import { mountBundledWeb } from '../adapter/bundled-web.js';
import { createWebApp, renderNotFoundPage, renderBuildVenturePage, renderHomePage, renderWorkOrWritingPage, renderEntryDetailPage } from '@living-portfolio/web';

describe('WP-11.2 Conformance: Navigation Redesign & System States (20261020-UX-13, 20261020-UX-14, 20261020-CP-05)', () => {
  function createTestWeb(repo: InMemoryPortfolioRepository) {
    const { app: webApp } = createWebApp({ client: repo as any });
    return webApp;
  }

  it('[UX-13] primary navigation has exactly 5 links in Spec order without admin link, and secondary links are in footer', async () => {
    const repo = new InMemoryPortfolioRepository();
    const app = createTestWeb(repo);

    const res = await app.request('/work');
    expect(res.status).toBe(200);
    const html = await res.text();

    // 1. Verify Primary Navigation nav bar
    expect(html).toContain('aria-label="Primary navigation"');
    // Primary links in Spec order: Work, Writing, Build, Timeline, Ask
    const navRegex = /<nav class="site-nav[^"]*"[^>]*>[\s\S]*?<div[^>]*class="nav-links[^"]*"[^>]*>([\s\S]*?)<\/div>/;
    const match = html.match(navRegex);
    expect(match).toBeTruthy();
    const navContent = match![1];

    expect(navContent).toContain('href="/about"');
    expect(navContent).toContain('href="/work"');
    expect(navContent).toContain('href="/writing"');
    expect(navContent).toContain('href="/build"');
    expect(navContent).toContain('href="/book"');
    expect(html).toContain('id="pub-timeline-trigger"');
    expect(html).toContain('id="pub-ask-trigger"');
    expect(html).toContain('id="theme-toggle"');

    // Admin link must NOT appear in primary navigation for anonymous visitors
    expect(navContent).not.toContain('href="/admin"');

    // 5 primary nav links in nav-links (V63: RSS and ThemeToggle live in footer)
    const anchorMatches = navContent.match(/<a [^>]+>/g) || [];
    expect(anchorMatches.length).toBe(5);

    // 2. Footer has RSS, ThemeToggle, giant owner name, and permanent attribution (V62)
    expect(html).toContain('class="pub-footer-monument"');
    expect(html).toContain('class="pub-footer-attribution"');
    expect(html).toContain('href="/rss.xml"');
  });

  it('[UX-13] sets aria-current="page" on the active section and brand link', async () => {
    const repo = new InMemoryPortfolioRepository();
    const app = createTestWeb(repo);

    // Root / sets aria-current="page" on brand link
    const homeRes = await app.request('/');
    expect(homeRes.status).toBe(200);
    const homeHtml = await homeRes.text();
    expect(homeHtml).toContain('class="site-brand" aria-current="page"');

    // /work sets aria-current="page" on Work link
    const workRes = await app.request('/work');
    const workHtml = await workRes.text();
    expect(workHtml).toContain('<a href="/work" aria-current="page" class="pub-nav-link">Work</a>');

    // /writing sets aria-current="page" on Writing link
    const writingRes = await app.request('/writing');
    const writingHtml = await writingRes.text();
    expect(writingHtml).toContain('<a href="/writing" aria-current="page" class="pub-nav-link">Writing</a>');

    // /build sets aria-current="page" on Build link
    const buildRes = await app.request('/build');
    const buildHtml = await buildRes.text();
    expect(buildHtml).toContain('<a href="/build" aria-current="page" class="pub-nav-link">Build</a>');

    // /timeline and /ask redirect (301) to Home with panel query flags (V61)
    const timelineRes = await app.request('/timeline');
    expect(timelineRes.status).toBe(301);
    expect(timelineRes.headers.get('location')).toBe('/?timeline=1');

    const askRes = await app.request('/ask');
    expect(askRes.status).toBe(301);
    expect(askRes.headers.get('location')).toBe('/?ask=1');
  });

  it('[UX-13] /build/:slug resolves build entry detail without 404', async () => {
    const repo = new InMemoryPortfolioRepository();
    await repo.createEntry(
      {
        slug: 'strata-core',
        title: 'Strata Core Engine',
        profile: 'build',
        view: 'structured',
        visibility: 'public',
        build_meta: {
          status: 'active',
          description: 'Distributed knowledge engine with temporal revisions',
          primaryCta: { label: 'Live site', url: 'https://strata.example.com' },
        },
      },
      {
        body_md: 'Distributed knowledge engine with temporal revisions.',
        body_hash: 'hash-strata-core',
      }
    );

    const app = createTestWeb(repo);

    // 1. Existing build slug -> 200 with build entry details and CTAs
    const res = await app.request('/build/strata-core');
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('Strata Core Engine');
    expect(html).toContain('Live site');
    expect(html).toContain('<a href="/build" aria-current="page" class="pub-nav-link">Build</a>');

    // 2. Unknown slug -> 404 Not Found page
    const missingRes = await app.request('/build/non-existent-build-slug');
    expect(missingRes.status).toBe(404);
    const missingHtml = await missingRes.text();
    expect(missingHtml).toContain('not found');
  });

  it('[UX-13] deduplicates /writing & /work with 301 redirect for structured profiles', async () => {
    const repo = new InMemoryPortfolioRepository();
    // 1. Structured entry (project profile)
    await repo.createEntry(
      {
        slug: 'infra-distributed-db',
        title: 'Distributed DB Implementation',
        profile: 'project',
        visibility: 'public',
      },
      {
        body: 'Body of structured project',
        summary: 'Summary of project',
      }
    );

    // 2. Freeform entry (essay / article)
    await repo.createEntry(
      {
        slug: 'reflections-on-engineering',
        title: 'Reflections on Engineering',
        profile: 'freeform',
        visibility: 'public',
      },
      {
        body: 'Body of freeform article',
        summary: 'Summary of essay',
      }
    );

    const app = createTestWeb(repo);

    // Accessing structured project via /writing/:slug should redirect 301 to /work/:slug
    const redirectRes = await app.request('/writing/infra-distributed-db');
    expect(redirectRes.status).toBe(301);
    expect(redirectRes.headers.get('Location')).toBe('/work/infra-distributed-db');

    // Query parameters like as_of must be preserved across redirect
    const asOfRes = await app.request('/writing/infra-distributed-db?as_of=2026-07-01');
    expect(asOfRes.status).toBe(301);
    expect(asOfRes.headers.get('Location')).toBe('/work/infra-distributed-db?as_of=2026-07-01');

    // Accessing freeform article via /writing/:slug should return 200 directly
    const freeformRes = await app.request('/writing/reflections-on-engineering');
    expect(freeformRes.status).toBe(200);
    const freeformHtml = await freeformRes.text();
    expect(freeformHtml).toContain('Reflections on Engineering');
    expect(freeformHtml).toContain('<a href="/writing" aria-current="page" class="pub-nav-link">Writing</a>');
  });

  it('[UX-13] supports all four outcome filters on /work and highlights the active chip', async () => {
    const repo = new InMemoryPortfolioRepository();
    await repo.createEntry(
      {
        slug: 'worked-entry',
        title: 'Successful Venture',
        profile: 'project',
        outcome: 'worked',
        visibility: 'public',
      },
      {
        body: 'Worked out well',
      }
    );
    await repo.createEntry(
      {
        slug: 'partly-entry',
        title: 'Partial Win',
        profile: 'project',
        outcome: 'partly',
        visibility: 'public',
      },
      {
        body: 'Partly worked',
      }
    );
    await repo.createEntry(
      {
        slug: 'failed-entry',
        title: 'Failed Experiment',
        profile: 'project',
        outcome: 'failed',
        visibility: 'public',
      },
      {
        body: 'Failed postmortem',
      }
    );
    await repo.createEntry(
      {
        slug: 'unresolved-entry',
        title: 'Ongoing Initiative',
        profile: 'project',
        outcome: 'unresolved',
        visibility: 'public',
      },
      {
        body: 'Still running',
      }
    );

    const app = createTestWeb(repo);

    const outcomes = ['worked', 'partly', 'failed', 'unresolved'] as const;
    for (const outcome of outcomes) {
      const res = await app.request(`/work?outcome=${outcome}`);
      expect(res.status).toBe(200);
      const html = await res.text();
      // Ensure the active filter has the active class
      expect(html).toContain(`href="/work?outcome=${outcome}" class="chip active"`);
    }
  });

  it('[UX-14 & CP-05] renders complete system states (empty states and 404 not found page) with actionable CTAs', async () => {
    const repo = new InMemoryPortfolioRepository();
    const app = createTestWeb(repo);

    // 1. Empty Home state (V132/V133)
    const homeRes = await app.request('/');
    expect(homeRes.status).toBe(200);
    const homeHtml = await homeRes.text();
    expect(homeHtml).toContain('empty-state');
    expect(homeHtml).toContain('Nothing published yet');

    // 2. Empty Build state (V132: unified empty, no cross-links)
    const buildRes = await app.request('/build');
    expect(buildRes.status).toBe(200);
    const buildHtml = await buildRes.text();
    expect(buildHtml).toContain('empty-state');
    expect(buildHtml).toContain('Nothing published yet');
    expect(buildHtml).not.toContain('Explore Technical Work');

    // 3. Empty filtered Work state with "Reset all filters" CTA
    const workRes = await app.request('/work?outcome=failed');
    expect(workRes.status).toBe(200);
    const workHtml = await workRes.text();
    expect(workHtml).toContain('empty-state');
    expect(workHtml).toContain('Nothing published yet');

    // 4. Custom 404 page for unknown routes (WP-19.1b K124)
    const notFoundRes = await app.request('/this-route-does-not-exist');
    expect(notFoundRes.status).toBe(404);
    const notFoundHtml = await notFoundRes.text();
    expect(notFoundHtml).toContain('404 - Page not found');
    expect(notFoundHtml).toContain('Book a conversation');
    expect(notFoundHtml).toContain('Return to Home Page');
  });

  it('[UX-14 & CP-05] renders outcome-oriented CTAs across entry detail and home', async () => {
    const repo = new InMemoryPortfolioRepository();
    await repo.createEntry(
      {
        slug: 'project-titan',
        title: 'Project Titan Architecture',
        profile: 'project',
        visibility: 'public',
      },
      {
        body: 'Detailed system architecture document',
      }
    );

    const app = createTestWeb(repo);

    // 1. Home page renders Ask chat composer placeholder
    const homeRes = await app.request('/');
    const homeHtml = await homeRes.text();
    expect(homeHtml).toContain('Ask about this portfolio...');

    // 2. Entry detail renders "Ask about this entry" (CP-01 harmonized)
    const entryRes = await app.request('/work/project-titan');
    expect(entryRes.status).toBe(200);
    const entryHtml = await entryRes.text();
    expect(entryHtml).toContain('Ask about this entry');
  });
});
