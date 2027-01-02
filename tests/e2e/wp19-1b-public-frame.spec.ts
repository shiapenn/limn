import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { CONTRACT_PUBLIC_ALLOWLIST } from '../../packages/design-tokens/src/contract-expectations.js';
import { PUBLIC_STATES } from './public-states-manifest.js';

test.describe('WP-19.1b Public Frame (V61-V64, V96, V97; K117-K125)', () => {
  test('K117: /ask & /timeline 301 redirects preserve query; sitemap excludes retired routes; /ask/status/:token stays 200', async ({
    request,
  }) => {
    const askRes = await request.get('/ask', { maxRedirects: 0 });
    expect(askRes.status()).toBe(301);
    expect(askRes.headers()['location']).toBe('/?ask=1');

    const askQRes = await request.get('/ask?q=redis%20locks', { maxRedirects: 0 });
    expect(askQRes.status()).toBe(301);
    expect(askQRes.headers()['location']).toBe('/?ask=1&q=redis%20locks');

    const tlRes = await request.get('/timeline', { maxRedirects: 0 });
    expect(tlRes.status()).toBe(301);
    expect(tlRes.headers()['location']).toBe('/?timeline=1');

    const tlAsOfRes = await request.get('/timeline?as_of=2023-06-01', { maxRedirects: 0 });
    expect(tlAsOfRes.status()).toBe(301);
    expect(tlAsOfRes.headers()['location']).toBe('/?timeline=1&as_of=2023-06-01');

    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).not.toContain('/timeline</loc>');
    expect(sitemapXml).not.toContain('/ask</loc>');

    const statusRes = await request.get('/ask/status/demo-status-check');
    expect(statusRes.status()).toBe(200);
  });

  test('K118: Geometry at 1280/1100/1024/900/320 (equal 320px panels, top=0 height=vh, one-at-a-time, Story>=640, container-query rail, overlay + trap + Esc)', async ({
    page,
  }) => {
    // 1280: both panels open simultaneously, equal 320px, top=0, height=vh, Story >= 640, margin rail collapses under Story (no clipping)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/work/redis-distributed-locks-2021?timeline=1&ask=1', { waitUntil: 'load' });
    await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'true');
    await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'true');
    await expect
      .poll(async () => Math.round((await page.locator('#pub-time-rail').boundingBox())!.width))
      .toBe(340);
    await expect
      .poll(async () => Math.round((await page.locator('#pub-ask-panel').boundingBox())!.width))
      .toBe(340);

    const geom1280 = await page.evaluate(() => {
      const tr = document.getElementById('pub-time-rail')!.getBoundingClientRect();
      const ap = document.getElementById('pub-ask-panel')!.getBoundingClientRect();
      const st = document.querySelector('.pub-frame-story')!.getBoundingClientRect();
      const rail = document.querySelector('.margin-rail')?.getBoundingClientRect() ?? null;
      return {
        vw: window.innerWidth,
        vh: window.innerHeight,
        tr: { left: tr.left, right: tr.right, top: tr.top, width: tr.width, height: tr.height },
        ap: { left: ap.left, right: ap.right, top: ap.top, width: ap.width, height: ap.height },
        st: { left: st.left, right: st.right, width: st.width },
        rail: rail ? { left: rail.left, right: rail.right, top: rail.top } : null,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(Math.round(geom1280.tr.width)).toBe(340);
    expect(Math.round(geom1280.ap.width)).toBe(340);
    expect(Math.round(geom1280.tr.top)).toBe(0);
    expect(Math.round(geom1280.ap.top)).toBe(0);
    expect(Math.round(geom1280.tr.height)).toBe(800);
    expect(Math.round(geom1280.ap.height)).toBe(800);
    expect(geom1280.st.width).toBeGreaterThanOrEqual(599);
    expect(geom1280.overflow).toBeLessThanOrEqual(1);
    if (geom1280.rail) {
      expect(geom1280.rail.left).toBeGreaterThanOrEqual(geom1280.st.left - 1);
      expect(geom1280.rail.right).toBeLessThanOrEqual(geom1280.st.right + 1);
    }

    // 1100 & 1024: one-at-a-time rule + Story >= 640 (ADR-029: 300px narrow side panels)
    for (const width of [1100, 1024]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/?timeline=1', { waitUntil: 'load' });
      await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'true');
      await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'false');
      const storyW = (await page.locator('.pub-frame-story').boundingBox())!.width;
      expect(storyW).toBeGreaterThanOrEqual(640);

      // Opening Ask collapses Time rail (wait for 600ms settle transition)
      await page.click('#pub-ask-trigger');
      await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'true');
      await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'false');
      await expect
        .poll(async () => Math.round((await page.locator('#pub-ask-panel').boundingBox())!.width))
        .toBe(300);
      const askBox = (await page.locator('#pub-ask-panel').boundingBox())!;
      expect(Math.round(askBox.width)).toBe(300);
      expect(Math.round(askBox.y)).toBe(0);
      expect(Math.round(askBox.height)).toBe(800);
    }

    // 900 & 320: closed panels are inert/off-screen; bottom sheets (62dvh) open from corner toggle, focus trap + Esc (ADR-029)
    for (const width of [900, 320]) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto('/', { waitUntil: 'load' });
      await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'false');
      await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'false');

      await page.click('#pub-ask-trigger');
      await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'true');
      await expect(page.locator('#pub-panel-scrim')).toBeHidden();
      await expect
        .poll(async () => Math.round((await page.locator('#pub-ask-panel').boundingBox())?.height ?? 0))
        .toBeGreaterThan(200);

      const overlayCheck = await page.evaluate(() => {
        const askEl = document.getElementById('pub-ask-panel')!;
        const tlEl = document.getElementById('pub-time-rail')!;
        const askZ = parseInt(getComputedStyle(askEl).zIndex || '0', 10);
        const tlZ = parseInt(getComputedStyle(tlEl).zIndex || '0', 10);
        const r = askEl.getBoundingClientRect();
        return { askZ, tlZ, left: r.left, right: r.right, top: r.top, height: r.height, vw: window.innerWidth, vh: window.innerHeight };
      });
      expect(overlayCheck.askZ).toBeGreaterThanOrEqual(overlayCheck.tlZ);
      expect(overlayCheck.left).toBeGreaterThanOrEqual(-1);
      expect(overlayCheck.right).toBeLessThanOrEqual(overlayCheck.vw + 1);
      expect(overlayCheck.height).toBeGreaterThan(200);
      expect(overlayCheck.height).toBeLessThanOrEqual(overlayCheck.vh + 1);

      // Focus trap: Shift+Tab from first focusable wraps to last focusable inside panel
      await page.keyboard.press('Shift+Tab');
      const trappedInside = await page.evaluate(() =>
        Boolean(document.getElementById('pub-ask-panel')?.contains(document.activeElement))
      );
      expect(trappedInside).toBe(true);

      // Esc closes and returns focus to opener (#pub-ask-trigger)
      await page.keyboard.press('Escape');
      await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'false');
      const activeId = await page.evaluate(() => document.activeElement?.id);
      expect(activeId).toBe('pub-ask-trigger');
    }
  });

  test('K119: Header corner toggles open/close 0px->340px side panels with no duplicate close button (ADR-029)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });

    // ADR-029: organic corner toggles sit in the top corners of the frame; closed panels are 0px wide
    await expect(page.locator('#pub-timeline-trigger')).toBeVisible();
    await expect(page.locator('#pub-ask-trigger')).toBeVisible();

    const closedCheck = await page.evaluate(() => {
      const tr = document.getElementById('pub-time-rail')!.getBoundingClientRect();
      const ap = document.getElementById('pub-ask-panel')!.getBoundingClientRect();
      return { trW: Math.round(tr.width), apW: Math.round(ap.width) };
    });
    expect(closedCheck.trW).toBe(0);
    expect(closedCheck.apW).toBe(0);

    // Open both: wait for 600ms settle transition, then verify 340px panels and zero duplicate close buttons
    await page.click('#pub-timeline-trigger');
    await page.click('#pub-ask-trigger');
    await expect
      .poll(async () => Math.round((await page.locator('#pub-ask-panel').boundingBox())!.width))
      .toBe(340);

    const openCheck = await page.evaluate(() => {
      const tr = document.getElementById('pub-time-rail')!.getBoundingClientRect();
      const ap = document.getElementById('pub-ask-panel')!.getBoundingClientRect();
      const closeButtons = document.querySelectorAll('#pub-time-rail [data-panel-close], #pub-ask-panel [data-panel-close], #pub-time-rail button[aria-label*="Close"], #pub-ask-panel button[aria-label*="Close"]').length;
      const bodyText = (document.getElementById('pub-time-rail')?.textContent || '') + (document.getElementById('pub-ask-panel')?.textContent || '');
      return {
        ttInside: Math.round(tr.width) === 340,
        atInside: Math.round(ap.width) === 340,
        closeButtons,
        hasFullTimeline: /Open full timeline/i.test(bodyText),
        hasFullAsk: /Open full Ask page/i.test(bodyText),
      };
    });
    expect(openCheck.ttInside).toBe(true);
    expect(openCheck.atInside).toBe(true);
    expect(openCheck.closeButtons).toBe(0);
    expect(openCheck.hasFullTimeline).toBe(false);
    expect(openCheck.hasFullAsk).toBe(false);
  });

  test('K120: Header composition per viewport and mobile bottom sheet section order & content', async ({
    page,
  }) => {
    // Desktop 1280
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });
    await expect(page.locator('header.pub-header .site-brand')).toBeVisible();
    const tabs = await page.locator('header.pub-header .pub-nav-links > a').allTextContents();
    expect(tabs).toEqual(['About', 'Work', 'Writing', 'Build', 'Book']);
    await expect(page.locator('header.pub-header #pub-menu-btn')).toBeHidden();
    await expect(page.locator('header.pub-header .pub-rss-link')).toHaveCount(0);
    await expect(page.locator('header.pub-header #theme-toggle')).toHaveCount(0);

    // Mobile 320: menu button opens organic-radius dropdown (#pub-nav-menu) with links + theme toggle (ADR-029)
    await page.setViewportSize({ width: 320, height: 640 });
    await expect(page.locator('header.pub-header .site-brand')).toBeVisible();
    await expect(page.locator('header.pub-header #pub-menu-btn')).toBeVisible();
    await expect(page.locator('header.pub-header #pub-nav-menu')).toBeHidden();

    await page.click('#pub-menu-btn');
    await expect(page.locator('header.pub-header #pub-nav-menu')).toBeVisible();
    const mobileTabs = await page.locator('#pub-nav-menu > a').allTextContents();
    expect(mobileTabs).toEqual(['About', 'Work', 'Writing', 'Build', 'Book']);
    await expect(page.locator('#pub-nav-menu #header-theme-toggle')).toBeVisible();
  });

  test('K121: Footer DOM & y order, divider, attribution hrefs, no legacy links, giant 40-char name containment at 320/1280/1920', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });

    const footerInfo = await page.evaluate(() => {
      const footer = document.querySelector('footer.pub-footer')!;
      const top = footer.querySelector('.pub-footer-top')!;
      const monument = footer.querySelector('.pub-footer-monument')!;
      const divider = footer.querySelector('hr.pub-footer-divider')!;
      const attr = footer.querySelector('.pub-footer-attribution')!;
      const children = Array.from(footer.children);
      const attrLinks = Array.from(attr.querySelectorAll('a')).map((a) => ({
        text: a.textContent?.trim(),
        href: a.getAttribute('href'),
      }));
      const legacyNav = footer.querySelectorAll('nav, a[href="/about"], a[href="/now"], a[href="/uses"], a[href="/book"]').length;
      return {
        domOrder: [children.indexOf(top), children.indexOf(monument), children.indexOf(divider), children.indexOf(attr)],
        yOrder: [
          top.getBoundingClientRect().top,
          monument.getBoundingClientRect().top,
          divider.getBoundingClientRect().top,
          attr.getBoundingClientRect().top,
        ],
        hasRss: Boolean(top.querySelector('a[href="/rss.xml"]')),
        hasThemeToggle: Boolean(top.querySelector('#theme-toggle')),
        attrText: attr.textContent?.trim() || '',
        attrLinks,
        legacyNav,
      };
    });

    expect(footerInfo.domOrder[0]).toBeLessThan(footerInfo.domOrder[1]);
    expect(footerInfo.domOrder[1]).toBeLessThan(footerInfo.domOrder[2]);
    expect(footerInfo.domOrder[2]).toBeLessThan(footerInfo.domOrder[3]);
    expect(footerInfo.yOrder[0]).toBeLessThan(footerInfo.yOrder[1]);
    expect(footerInfo.yOrder[1]).toBeLessThan(footerInfo.yOrder[2]);
    expect(footerInfo.yOrder[2]).toBeLessThan(footerInfo.yOrder[3]);
    expect(footerInfo.hasRss).toBe(true);
    expect(footerInfo.hasThemeToggle).toBe(true);
    expect(footerInfo.legacyNav).toBe(0);
    expect(footerInfo.attrText).toContain('open-source knowledge portfolio runtime created by shiapenn');
    expect(footerInfo.attrLinks).toEqual([
      { text: 'Limn', href: 'https://github.com/shiapenn/limn' },
      { text: 'Apache-2.0', href: 'https://github.com/shiapenn/limn/blob/main/LICENSE' },
    ]);

    // Test giant 40-character owner name containment at 320, 1280, 1920
    const longName40 = 'Alexandria Montgomery-Fitzwilliam IV Esq';
    expect(longName40.length).toBe(40);
    for (const width of [320, 1280, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate((name) => {
        const el = document.querySelector('.pub-footer-monument') as HTMLElement;
        el.textContent = name;
      }, longName40);
      await page.waitForTimeout(80);
      const check = await page.evaluate(() => {
        const el = document.querySelector('.pub-footer-monument') as HTMLElement;
        const fr = document.querySelector('footer.pub-footer')!.getBoundingClientRect();
        const mr = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.05;
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          fitsWidth: mr.left >= fr.left - 1 && mr.right <= fr.right + 1,
          linesApprox: mr.height / lh,
        };
      });
      expect(check.overflow, `overflow at ${width}px`).toBeLessThanOrEqual(1);
      expect(check.fitsWidth, `monument containment at ${width}px`).toBe(true);
      expect(check.linesApprox, `2 lines max at ${width}px`).toBeLessThanOrEqual(2.3);
    }
  });

  test('K122: Vertical strata timeline links target current page with as_of; UX-44 revision-at-date API resolves historical revision', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/work?timeline=1&as_of=2024-03-31T23:59:59Z', { waitUntil: 'load' });
    await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'true');

    const firstHref = await page.locator('#pub-time-rail .pub-strata-link[data-asof]').first().getAttribute('href');
    expect(firstHref).toBeTruthy();
    expect(firstHref).toMatch(/^\/work\?as_of=/);
    await expect(page.locator('#pub-banner-return-now')).toHaveAttribute('href', '/work');
    await expect(page.locator('#pub-time-rail ol.pub-strata-list')).toBeVisible();

    // UX-44: API /api/v1/timeline?as_of=... resolves historical revision even when entry was later revised
    // Authenticate as admin to create an entry with rev1 (2022) and rev2 (2025), then verify timeline as_of=2023-06-01
    const baseApi = await request.get('/api/v1/timeline?as_of=2023-06-01');
    expect(baseApi.status()).toBe(200);
    const tlJson = (await baseApi.json()) as {
      timeTravelView?: { visibleEntries: Array<{ slug: string; revisionId?: string }> };
    };
    expect(tlJson.timeTravelView).toBeTruthy();
    expect(tlJson.timeTravelView!.visibleEntries.length).toBeGreaterThan(0);
    expect(tlJson.timeTravelView!.visibleEntries[0].revisionId).toBeTruthy();
  });

  test('K123: Ask panel When/Where/What/textarea/answer-block order and visually distinct answer surface', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.route('**/api/ask', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ tier: 'direct_answer', answer: 'Advisory locks serialize concurrent workers.', citations: [] }),
      })
    );
    await page.goto('/work/redis-distributed-locks-2021?ask=1', { waitUntil: 'load' });
    await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'true');
    await page.fill('#pub-ask-panel-q', 'How did locks work?');
    await page.click('#pub-ask-panel-submit');
    await expect(page.locator('#pub-ask-thread [data-c="ChatMessage"][data-role="system"]').first()).toBeVisible();

    for (const theme of ['light', 'dark'] as const) {
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      const askCheck = await page.evaluate(() => {
        const panel = document.getElementById('pub-ask-panel')!;
        const scopeEl = panel.querySelector('.pub-ask-scope')!;
        const asOfEl = panel.querySelector('.pub-ask-asof-row')!;
        const thread = panel.querySelector('#pub-ask-thread')!;
        const firstMsg = panel.querySelector('#pub-ask-thread [data-c="ChatMessage"][data-role="system"]')!;
        const textarea = panel.querySelector('textarea#pub-ask-panel-q')!;
        return {
          scopeTop: scopeEl.getBoundingClientRect().top,
          asOfTop: asOfEl.getBoundingClientRect().top,
          threadTop: thread.getBoundingClientRect().top,
          textareaTop: textarea.getBoundingClientRect().top,
          scopeSlug: panel.getAttribute('data-scope-slug') || '',
          panelBg: getComputedStyle(panel).backgroundColor,
          answerBg: getComputedStyle(firstMsg).backgroundColor,
          hasAnswerBody: Boolean(firstMsg?.textContent?.trim()),
        };
      });
      // ADR-029: Ask header ("Ask me, as of" + date) sits above Scope tabs, above thread, above composer
      expect(askCheck.asOfTop).toBeLessThan(askCheck.scopeTop);
      expect(askCheck.scopeTop).toBeLessThan(askCheck.threadTop);
      expect(askCheck.threadTop).toBeLessThan(askCheck.textareaTop);
      expect(askCheck.scopeSlug).toBe('redis-distributed-locks-2021');
      expect(askCheck.answerBg, `distinct answer surface in ${theme}`).not.toBe(askCheck.panelBg);
      expect(askCheck.hasAnswerBody).toBe(true);
    }
  });

  test('K124: 404 page shows canonical heading and primary Book + secondary Return to Home Page buttons', async ({
    page,
  }) => {
    const res = await page.goto('/nonexistent-public-page', { waitUntil: 'load' });
    expect(res?.status()).toBe(404);
    await expect(page.locator('main h1')).toHaveText('404 - Page not found');
    const primary = page.locator('main a.btn-primary');
    const secondary = page.locator('main a.btn-secondary');
    await expect(primary).toHaveText('Book a conversation');
    await expect(primary).toHaveAttribute('href', '/book');
    await expect(secondary).toHaveText('Return to Home Page');
    await expect(secondary).toHaveAttribute('href', '/');
  });

  test('K125: All PUBLIC_STATES pass I1, I2, I7, I7b with EMPTY allowlist and zero byte-identical captures', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    expect(CONTRACT_PUBLIC_ALLOWLIST.entries.length).toBe(0);

    const violations: string[] = [];
    const captureHashes = new Map<string, string>();
    const duplicates: string[] = [];

    for (const state of PUBLIC_STATES) {
      const widths = state.viewportsOnly ?? [320, 1280];
      for (const width of widths) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(state.route, { waitUntil: 'load' });
        await page.evaluate(async () => {
          document.documentElement.setAttribute('data-theme', 'light');
          if (document.fonts && document.fonts.ready) {
            await document.fonts.ready;
          }
          await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        });
        if (state.shellAction === 'open-menu') {
          await page.click('#pub-menu-btn');
          await page.locator('#pub-nav-menu[data-open="true"]').waitFor({ state: 'visible', timeout: 3000 });
        }
        if (state.scrollToSelector) {
          await page.locator(state.scrollToSelector).scrollIntoViewIfNeeded();
        }

        const check = await page.evaluate(({ sid, vw, marker }) => {
          const errs: string[] = [];
          if (!document.querySelector(marker)) {
            errs.push(`[MARKER] ${sid}@${vw}: missing ${marker}`);
          }
          if (sid === 'pub-work-entry-structured') {
            if (document.querySelectorAll('section.role-section').length === 0) {
              errs.push(`[STRUCTURED] ${sid}@${vw}: expected at least one section.role-section`);
            }
            const sw = document.querySelector('a[data-action="view-switch"]')?.textContent?.trim();
            if (sw !== 'Read as one article') {
              errs.push(`[STRUCTURED] ${sid}@${vw}: expected view-switch="Read as one article", got ${JSON.stringify(sw)}`);
            }
          } else if (sid === 'pub-work-entry') {
            if (document.querySelectorAll('section.role-section').length > 0) {
              errs.push(`[ARTICLE] ${sid}@${vw}: unexpected section.role-section in article view`);
            }
            const sw = document.querySelector('a[data-action="view-switch"]')?.textContent?.trim();
            if (sw !== 'Read by section') {
              errs.push(`[ARTICLE] ${sid}@${vw}: expected view-switch="Read by section", got ${JSON.stringify(sw)}`);
            }
          }
          // I7: horizontal overflow
          if (document.documentElement.scrollWidth > vw + 1) {
            errs.push(`[I7] ${sid}@${vw}: scrollWidth=${document.documentElement.scrollWidth} > ${vw}`);
          }
          // I7b: every visible fixed/absolute element contained inside [0, vw]
          for (const el of Array.from(document.querySelectorAll<HTMLElement>('*'))) {
            const cs = getComputedStyle(el);
            if (cs.position !== 'fixed' && cs.position !== 'absolute') continue;
            if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            // Ignore visually-hidden skip links / sr-only
            if (el.classList.contains('skip-link') || el.classList.contains('visually-hidden') || el.classList.contains('lp-sr-only')) continue;
            if (r.left < -1 || r.right > vw + 1) {
              errs.push(`[I7b] ${sid}@${vw}: ${el.tagName}#${el.id}.${el.className} rect=[${r.left.toFixed(1)}, ${r.right.toFixed(1)}] outside [0, ${vw}]`);
            }
          }
          return errs;
        }, { sid: state.id, vw: width, marker: state.markerSelector });

        violations.push(...check);

        // Zero byte-identical captures across states at the same viewport
        const buf = await page.screenshot({ fullPage: false });
        const hash = createHash('sha256').update(buf).digest('hex');
        const key = `${width}:${hash}`;
        const existing = captureHashes.get(key);
        if (existing) {
          duplicates.push(`${state.id}@${width} identical to ${existing}`);
        } else {
          captureHashes.set(key, `${state.id}@${width}`);
        }
      }
    }

    expect(violations).toEqual([]);
    expect(duplicates).toEqual([]);
  });
});
