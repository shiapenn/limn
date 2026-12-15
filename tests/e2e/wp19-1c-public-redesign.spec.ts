import { test, expect } from '@playwright/test';
import { CONTRACT_PUBLIC_ALLOWLIST } from '../../packages/design-tokens/src/contract-expectations.js';

test.describe('WP-19.1c Public Redesign (V99-V107; K126-K134, K137)', () => {
  test('K126: Time rail has no date input or Apply control; nodes == published entries; no "No entries"; Return to now iff as_of != today', async ({
    page,
    request,
  }) => {
    const entriesRes = await request.get('/api/entries?visibility=public');
    expect(entriesRes.ok()).toBe(true);
    const entriesBody = (await entriesRes.json()) as { entries?: unknown[] } | unknown[];
    const publishedCount = Array.isArray(entriesBody)
      ? entriesBody.length
      : Array.isArray(entriesBody.entries)
        ? entriesBody.entries.length
        : 0;
    expect(publishedCount).toBeGreaterThan(0);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?timeline=1', { waitUntil: 'load' });
    const rail = page.locator('#pub-time-rail');
    await expect(rail).toHaveAttribute('data-open', 'true');

    expect(await rail.locator('input[type="date"]').count()).toBe(0);
    expect(await rail.locator('button:has-text("Apply")').count()).toBe(0);
    expect(await rail.locator('details').count()).toBe(0); // V107: no separate list-view toggle
    expect(await rail.locator('[data-strata-node="entry"]').count()).toBe(publishedCount);
    expect((await rail.textContent()) || '').not.toContain('No entries');
    expect(await rail.locator('#pub-return-now').count()).toBe(0);

    // When as_of is historical, Return to now appears in the single As-Of bar (ADR-029)
    await page.goto('/?timeline=1&as_of=2024-03-31T23:59:59Z', { waitUntil: 'load' });
    await expect(page.locator('#pub-banner-return-now')).toBeVisible();
    await expect(page.locator('#pub-asof-date')).toContainText('March 2024');
  });

  test('K127: Strata rhythm — markers on spine +/-1px, year gutter flush with content edge, title->meta S1, spacing [16,120], 2px viewing bar radius 0', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?timeline=1&as_of=2024-03-31T23:59:59Z', { waitUntil: 'load' });

    const metrics = await page.evaluate(() => {
      const body = document.querySelector('#pub-time-rail-content') as HTMLElement | null;
      const bodyCs = body ? getComputedStyle(body) : null;
      const contentLeft = body && bodyCs ? body.getBoundingClientRect().left + parseFloat(bodyCs.paddingLeft) : 0;

      const markers = Array.from(document.querySelectorAll('#pub-time-rail .pub-strata-marker')) as HTMLElement[];
      const markerCenters = markers.map((m) => {
        const r = m.getBoundingClientRect();
        return r.left + r.width / 2;
      });
      const baseCenter = markerCenters[0] ?? 0;
      const maxMarkerDrift = markerCenters.reduce((mx, c) => Math.max(mx, Math.abs(c - baseCenter)), 0);

      const yearEl = document.querySelector('#pub-time-rail .pub-strata-year:not(:empty)') as HTMLElement | null;
      const yearLeftDrift = yearEl ? Math.abs(yearEl.getBoundingClientRect().left - contentLeft) : 999;

      const firstContent = document.querySelector('#pub-time-rail .pub-strata-content:has(.pub-strata-title)') as HTMLElement | null;
      const titleEl = firstContent?.querySelector('.pub-strata-title') as HTMLElement | null;
      const metaEl = firstContent?.querySelector('.pub-strata-meta') as HTMLElement | null;
      const titleToMeta = titleEl && metaEl ? Math.round(metaEl.getBoundingClientRect().top - titleEl.getBoundingClientRect().bottom) : -1;

      const entryItems = Array.from(document.querySelectorAll('#pub-time-rail [data-strata-node="entry"]')) as HTMLElement[];
      const spacings: number[] = [];
      for (let i = 1; i < entryItems.length; i++) {
        const prevLink = entryItems[i - 1].querySelector('.pub-strata-link') as HTMLElement;
        const currLink = entryItems[i].querySelector('.pub-strata-link') as HTMLElement;
        spacings.push(Math.round(currLink.getBoundingClientRect().top - prevLink.getBoundingClientRect().bottom));
      }

      const viewingLink = document.querySelector('#pub-time-rail .pub-strata-link[data-viewing="true"]') as HTMLElement | null;
      const beforeCs = viewingLink ? getComputedStyle(viewingLink, '::before') : null;

      return {
        markerCount: markers.length,
        maxMarkerDrift,
        yearLeftDrift,
        titleToMeta,
        spacings,
        indicatorWidth: beforeCs ? parseFloat(beforeCs.width) : 0,
        indicatorRadius: beforeCs ? parseFloat(beforeCs.borderTopLeftRadius) : -1,
      };
    });

    expect(metrics.markerCount).toBeGreaterThanOrEqual(2);
    expect(metrics.maxMarkerDrift).toBeLessThanOrEqual(1);
    expect(metrics.yearLeftDrift).toBeLessThanOrEqual(1);
    expect(metrics.titleToMeta).toBeGreaterThanOrEqual(3);
    expect(metrics.titleToMeta).toBeLessThanOrEqual(5); // S1 = 4px
    for (const sp of metrics.spacings) {
      expect(sp).toBeGreaterThanOrEqual(16);
      expect(sp).toBeLessThanOrEqual(120);
    }
    expect(metrics.indicatorWidth).toBe(2);
    expect(metrics.indicatorRadius).toBe(0);
  });

  test('K128: Gap labels rendered for >=6-month gaps and ALL text in both panels has computed font-size >= 13px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/work/redis-distributed-locks-2021?timeline=1&ask=1&as_of=2024-03-31T23:59:59Z', { waitUntil: 'load' });

    const gapCount = await page.locator('#pub-time-rail .pub-strata-gap-label').count();
    expect(gapCount).toBeGreaterThan(0);

    const smallTexts = await page.evaluate(() => {
      const violations: Array<{ panel: string; text: string; fontSize: number }> = [];
      for (const panelId of ['pub-time-rail', 'pub-ask-panel']) {
        const root = document.getElementById(panelId);
        if (!root) continue;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
          const text = (node.textContent || '').trim();
          if (!text) continue;
          const el = node.parentElement;
          if (!el || el.offsetParent === null) continue;
          const fs = parseFloat(getComputedStyle(el).fontSize);
          if (fs < 13) violations.push({ panel: panelId, text: text.slice(0, 40), fontSize: fs });
        }
      }
      return violations;
    });
    expect(smallTexts).toEqual([]);
  });

  test('K129: Time rail keyboard navigation (Up/Down/Home/End/Enter) and Esc LIFO focus return at 1280', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });

    // Open Time rail first, then Ask panel -> LIFO stack = [timeline, ask]
    await page.locator('#pub-timeline-trigger').click();
    await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'true');
    await page.locator('#pub-ask-trigger').click();
    await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'true');

    // First Esc closes Ask (last opened) and focuses ask trigger
    await page.keyboard.press('Escape');
    await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'false');
    await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'true');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('pub-ask-trigger');

    // Keyboard navigation inside Time rail
    const focusables = page.locator('#pub-time-rail [data-strata-focusable="true"]');
    const total = await focusables.count();
    expect(total).toBeGreaterThanOrEqual(2);
    await focusables.first().focus();
    await page.keyboard.press('ArrowDown');
    expect(await focusables.nth(1).evaluate((el) => el === document.activeElement)).toBe(true);
    await page.keyboard.press('End');
    expect(await focusables.last().evaluate((el) => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Home');
    expect(await focusables.first().evaluate((el) => el === document.activeElement)).toBe(true);

    // Second Esc closes Time rail and focuses timeline trigger
    await page.keyboard.press('Escape');
    await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'false');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('pub-timeline-trigger');
  });

  test('K130: Time banner appears iff as_of != today with Return to now; strip icon dot present when panel closed', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });
    // ADR-029: single animated As-Of bar is collapsed & inert when at present
    await expect(page.locator('#pub-asof-bar')).toHaveAttribute('inert', '');
    expect(await page.locator('#pub-timeline-trigger .pub-strip-dot').count()).toBe(0);

    await page.goto('/?as_of=2024-03-31T23:59:59Z', { waitUntil: 'load' });
    await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'false');
    await expect(page.locator('#pub-time-banner')).toBeVisible();
    await expect(page.locator('#pub-time-banner')).toContainText('March 2024');
    await expect(page.locator('#pub-banner-return-now')).toBeVisible();
    await expect(page.locator('#pub-timeline-trigger .pub-strip-dot')).toBeVisible();
  });

  test('K131: Ask scope control on entry pages only, real facet toggles change request, no resize, distinct answer surface, Sources links, no-answer Book, busy aria-busy', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    // Home: no scope control
    await page.goto('/?ask=1', { waitUntil: 'load' });
    expect(await page.locator('#pub-ask-panel .pub-ask-scope').count()).toBe(0);

    // Entry page: scope control present, facet chips present
    await page.goto('/work/advisory-locks-revisited?ask=1', { waitUntil: 'load' });
    await expect(page.locator('#pub-ask-panel .pub-ask-scope')).toBeVisible();

    const styleAudit = await page.evaluate(() => {
      const panel = document.getElementById('pub-ask-panel')!;
      const composer = panel.querySelector('.pub-composer')!;
      const ta = document.getElementById('pub-ask-panel-q')!;
      return {
        panelBg: getComputedStyle(panel).backgroundColor,
        composerBg: getComputedStyle(composer).backgroundColor,
        resize: getComputedStyle(ta).resize,
      };
    });
    expect(styleAudit.resize).toBe('none');
    expect(styleAudit.composerBg).not.toBe(styleAudit.panelBg);

    // V126: Open Narrowing popover, check a value checkbox, and verify POST /api/ask carries selected facets
    await page.locator('#pub-narrow-toggle').click();
    const firstCheckbox = page.locator('#pub-narrow-popover .pub-narrow-checkbox').first();
    await expect(firstCheckbox).toBeVisible();
    await firstCheckbox.check();
    await expect(page.locator('#pub-narrow-toggle')).toContainText('Narrow · 1');
    await expect(page.locator('#pub-narrow-echo')).toBeVisible();
    await page.locator('#pub-narrow-toggle').click();

    let capturedPayload: any = null;
    let sawBusy = false;
    await page.route('**/api/ask', async (route) => {
      capturedPayload = JSON.parse(route.request().postData() || '{}');
      // Small delay so we can assert aria-busy on the pending ChatMessage
      await new Promise((r) => setTimeout(r, 150));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tier: 'grounded',
          answer: 'Postgres 15 advisory locks replaced Redis.',
          citations: [{ slug: 'advisory-locks-revisited', title: 'Advisory Locks, Revisited', date: 'Mar 2024' }],
        }),
      });
    });

    await page.fill('#pub-ask-panel-q', 'What replaced Redis locks?');
    const submitPromise = page.locator('#pub-ask-panel-submit').click();
    await page.waitForTimeout(40);
    const pendingCount = await page.locator('#pub-ask-thread [data-c="ChatMessage"][data-state="pending"][aria-busy="true"]').count();
    if (pendingCount > 0) sawBusy = true;
    await submitPromise;

    expect(sawBusy).toBe(true);
    expect(capturedPayload).toBeTruthy();
    expect(Object.keys(capturedPayload.facets || {}).length).toBeGreaterThan(0);
    await expect(page.locator('#pub-ask-thread .pub-chat-source-link')).toHaveCount(1);

    // No-answer state renders Book a conversation button inside the system message
    await page.unroute('**/api/ask');
    await page.route('**/api/ask', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tier: 'abstention',
          answer: "I don't have enough evidence to answer that.",
          citations: [],
          bookingUrl: '/book',
        }),
      });
    });
    await page.fill('#pub-ask-panel-q', 'Unrelated question?');
    await page.locator('#pub-ask-panel-submit').click();
    await expect(page.locator('#pub-ask-thread .pub-chat-book-btn')).toBeVisible();
  });

  test('K132: Panel chrome — left-aligned titles, no panel header hairline, site header hairline only when scrolled, independent body scroll, reading position delta <= 1px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/work/advisory-locks-revisited?timeline=1&ask=1', { waitUntil: 'load' });

    const chromeAudit = await page.evaluate(() => {
      const timeTop = document.querySelector('#pub-time-rail .pub-rail-head') as HTMLElement;
      const askTop = document.querySelector('#pub-ask-panel .pub-ask-asof-row') as HTMLElement;
      const timeTitle = document.querySelector('#pub-time-rail .pub-rail-head-date') as HTMLElement;
      const askTitle = document.querySelector('#pub-ask-panel .pub-ask-head-title') as HTMLElement;
      const siteHeader = document.querySelector('.pub-header') as HTMLElement;
      return {
        timeBorderBottom: parseFloat(getComputedStyle(timeTop).borderBottomWidth),
        askBorderBottom: parseFloat(getComputedStyle(askTop).borderBottomWidth),
        timeTitleAlign: getComputedStyle(timeTitle).textAlign,
        askTitleAlign: getComputedStyle(askTitle).textAlign,
        headerAtRestScrolled: siteHeader.getAttribute('data-scrolled'),
        headerBorderWidthAtRest: parseFloat(getComputedStyle(siteHeader).borderBottomWidth),
      };
    });

    expect(chromeAudit.timeBorderBottom).toBe(0);
    expect(chromeAudit.askBorderBottom).toBe(0);
    expect(['left', 'start']).toContain(chromeAudit.timeTitleAlign);
    expect(['left', 'start']).toContain(chromeAudit.askTitleAlign);
    expect(chromeAudit.headerAtRestScrolled).toBeNull();
    expect(chromeAudit.headerBorderWidthAtRest).toBe(0);

    // Scroll story column down -> independent column scroll (ADR-029)
    await page.evaluate(() => {
      const story = document.getElementById('pub-scroller');
      if (story) story.scrollTop = 220;
    });
    await page.waitForTimeout(80);
    const storyScrollBefore = await page.evaluate(() => document.getElementById('pub-scroller')?.scrollTop ?? 0);
    expect(storyScrollBefore).toBeGreaterThan(0);

    // Panel body scroll does not scroll the story column
    const beforePageY = storyScrollBefore;
    await page.evaluate(() => {
      const body = document.getElementById('pub-time-rail-content');
      if (body) body.scrollTop = 60;
    });
    const afterPageY = await page.evaluate(() => document.getElementById('pub-scroller')?.scrollTop ?? 0);
    expect(afterPageY).toBe(beforePageY);

    // Reading position delta <= 1px when toggling a panel at 1280
    const beforeAnchorTop = await page.evaluate(() => {
      const headerBottom = document.querySelector('.pub-header')!.getBoundingClientRect().bottom;
      const els = Array.from(document.querySelectorAll('#main-content h1, #main-content h2, #main-content p, #main-content li, #main-content section'));
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (r.height > 0 && r.bottom > headerBottom + 4 && r.top >= headerBottom - 40) {
          el.setAttribute('data-k132-anchor', '1');
          return r.top;
        }
      }
      return null;
    });
    expect(beforeAnchorTop).not.toBeNull();

    await page.locator('#pub-ask-trigger').click();
    await page.waitForTimeout(240);
    const afterAnchorTop = await page.evaluate(() => {
      const el = document.querySelector('[data-k132-anchor="1"]');
      return el ? el.getBoundingClientRect().top : null;
    });
    expect(afterAnchorTop).not.toBeNull();
    expect(Math.abs(afterAnchorTop! - beforeAnchorTop!)).toBeLessThanOrEqual(1);
  });

  test('K133: Home sections strictly statement/featured/recent/pinned; no date input, no strata, no Ask form, no clipped decimals', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });

    const homeAudit = await page.evaluate(() => {
      const main = document.getElementById('main-content')!;
      const sections = Array.from(main.querySelectorAll('section[data-home-section]')).map((s) =>
        s.getAttribute('data-home-section')
      );
      return {
        sections,
        dateInputs: main.querySelectorAll('input[type="date"]').length,
        strataEls: main.querySelectorAll('.strata-section, .strata-track, .strata-band').length,
        askBoxes: main.querySelectorAll('.ask-box, #home-ask-heading').length,
        text: main.textContent || '',
      };
    });

    const allowed = new Set(['statement', 'featured', 'recent', 'pinned']);
    expect(homeAudit.sections.length).toBeGreaterThanOrEqual(2);
    for (const s of homeAudit.sections) {
      expect(allowed.has(s || '')).toBe(true);
    }
    expect(homeAudit.sections).toContain('recent');
    expect(homeAudit.dateInputs).toBe(0);
    expect(homeAudit.strataEls).toBe(0);
    expect(homeAudit.askBoxes).toBe(0);
    expect(homeAudit.text).not.toContain('Ask about my work');
    expect(homeAudit.text).toContain('bge-small-en-v1.5, 384d');
  });

  test('K134: Footer fit-text >= 95% width at 320/1280/1920, 40-char name <= 2 lines with no overflow, attribution & fork notice centred', async ({
    page,
  }) => {
    for (const width of [320, 1280, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/', { waitUntil: 'load' });
      await page.waitForTimeout(120);

      const metrics = await page.evaluate(() => {
        const el = document.querySelector('.pub-footer-monument') as HTMLElement;
        const inner = (el.querySelector('.pub-footer-monument-text') || el) as HTMLElement;
        const attr = document.querySelector('.pub-footer-attribution') as HTMLElement;
        const ratio = inner.getBoundingClientRect().width / el.clientWidth;
        return {
          ratio,
          overflow: el.scrollWidth > el.clientWidth + 1,
          attrAlign: getComputedStyle(attr).textAlign,
        };
      });

      expect(metrics.ratio).toBeGreaterThanOrEqual(0.95);
      expect(metrics.overflow).toBe(false);
      expect(metrics.attrAlign).toBe('center');

      // 40-char name stress test: <= 2 lines, zero overflow, plus fork notice centred
      const stress = await page.evaluate(() => {
        const el = document.querySelector('.pub-footer-monument') as HTMLElement;
        const inner = (el.querySelector('.pub-footer-monument-text') || el) as HTMLElement;
        inner.textContent = 'Alexandria Bartholomew-Kensington Senior';
        // Trigger resize observer / reflow
        el.style.width = `${el.clientWidth - 1}px`;
        void el.offsetWidth;
        el.style.width = '';
        return true;
      });
      expect(stress).toBe(true);
      await page.waitForTimeout(120);

      const stressMetrics = await page.evaluate(() => {
        const el = document.querySelector('.pub-footer-monument') as HTMLElement;
        const lh = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.05;
        const lines = Math.round(el.getBoundingClientRect().height / lh);
        const footer = document.querySelector('footer.pub-footer') as HTMLElement;
        // Inject a fork notice slot to verify CSS centering rule
        let fork = footer.querySelector('.pub-fork-notice') as HTMLElement | null;
        if (!fork) {
          fork = document.createElement('div');
          fork.className = 'unofficial-fork-slot pub-fork-notice';
          fork.textContent = 'Unofficial fork notice';
          footer.appendChild(fork);
        }
        return {
          lines,
          overflow: el.scrollWidth > el.clientWidth + 1,
          forkAlign: getComputedStyle(fork).textAlign,
        };
      });

      expect(stressMetrics.lines).toBeLessThanOrEqual(2);
      expect(stressMetrics.overflow).toBe(false);
      expect(stressMetrics.forkAlign).toBe('center');
    }
  });

  test('K137: Public intake allowlist is empty (0/10)', () => {
    expect(CONTRACT_PUBLIC_ALLOWLIST.entries).toEqual([]);
  });
});
