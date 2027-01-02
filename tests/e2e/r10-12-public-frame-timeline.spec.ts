import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn, resetRuntimeSettings } from './helpers.js';

test.describe('R10-12a Public Frame Centering, Full-Width Footer, Interactive Timeline & Appearance Boundary', () => {
  test.afterAll(async () => {
    await resetRuntimeSettings().catch(() => {});
  });

  test('1. Main reading content column is comfortably constrained and horizontally centered inside .pub-frame-story (1280, 1440, panels open/closed, 320 mobile)', async ({
    page,
  }) => {
    for (const width of [1280, 1440]) {
      await page.setViewportSize({ width, height: 860 });
      await page.goto('/', { waitUntil: 'load' });

      // Panels closed: .pub-main is centered inside .pub-frame-story with comfortable reading width
      const closed = await page.evaluate(() => {
        const story = document.querySelector('.pub-frame-story')!.getBoundingClientRect();
        const main = document.querySelector('main.pub-main')!.getBoundingClientRect();
        return {
          storyLeft: story.left,
          storyRight: story.right,
          storyWidth: story.width,
          mainLeft: main.left,
          mainRight: main.right,
          mainWidth: main.width,
          leftGap: main.left - story.left,
          rightGap: story.right - main.right,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(closed.mainWidth, `reading width at ${width}px`).toBeLessThanOrEqual(880);
      expect(closed.mainWidth, `reading width not collapsed at ${width}px`).toBeGreaterThanOrEqual(600);
      expect(Math.abs(closed.leftGap - closed.rightGap), `horizontal symmetry at ${width}px`).toBeLessThanOrEqual(2);
      expect(closed.leftGap, `centered with side margins at ${width}px`).toBeGreaterThan(100);
      expect(closed.overflow).toBeLessThanOrEqual(1);

      // Timeline open: .pub-main stays horizontally centered inside narrower .pub-frame-story
      await page.click('#pub-timeline-trigger');
      await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'true');
      await expect
        .poll(async () => Math.round((await page.locator('#pub-time-rail').boundingBox())!.width))
        .toBe(340);

      const withRail = await page.evaluate(() => {
        const story = document.querySelector('.pub-frame-story')!.getBoundingClientRect();
        const main = document.querySelector('main.pub-main')!.getBoundingClientRect();
        return {
          leftGap: main.left - story.left,
          rightGap: story.right - main.right,
          mainWidth: main.width,
          storyWidth: story.width,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(Math.abs(withRail.leftGap - withRail.rightGap), `centered with rail open at ${width}px`).toBeLessThanOrEqual(2);
      expect(withRail.mainWidth).toBeLessThanOrEqual(withRail.storyWidth + 1);
      expect(withRail.overflow).toBeLessThanOrEqual(1);
    }

    // Mobile 320px: clean full-width reading column with zero horizontal overflow
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/', { waitUntil: 'load' });
    const mobile = await page.evaluate(() => {
      const story = document.querySelector('.pub-frame-story')!.getBoundingClientRect();
      const main = document.querySelector('main.pub-main')!.getBoundingClientRect();
      return {
        leftGap: main.left - story.left,
        rightGap: story.right - main.right,
        mainWidth: main.width,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(Math.abs(mobile.leftGap - mobile.rightGap)).toBeLessThanOrEqual(2);
    expect(mobile.mainWidth).toBeGreaterThanOrEqual(318);
    expect(mobile.overflow).toBeLessThanOrEqual(1);
  });

  test('2. Full-width footer matches top navigation bar edges across 320, 1280, and 1440 (and with side panel open)', async ({
    page,
  }) => {
    for (const width of [320, 1280, 1440]) {
      await page.setViewportSize({ width, height: 860 });
      await page.goto('/', { waitUntil: 'load' });

      const metrics = await page.evaluate(() => {
        const headerEl = document.querySelector('header.pub-header')!;
        const footerEl = document.querySelector('footer.pub-footer')!;
        const header = headerEl.getBoundingClientRect();
        const footer = footerEl.getBoundingClientRect();
        const headerStyle = getComputedStyle(headerEl);
        const footerStyle = getComputedStyle(footerEl);
        const scroller = document.getElementById('pub-scroller')!;
        const scrollbarW = scroller.offsetWidth - scroller.clientWidth;
        return {
          headerLeft: header.left,
          headerRight: header.right,
          headerWidth: header.width,
          headerPaddingLeft: headerStyle.paddingLeft,
          headerPaddingRight: headerStyle.paddingRight,
          footerLeft: footer.left,
          footerRight: footer.right,
          footerWidth: footer.width,
          scrollbarW,
          footerMaxWidth: footerStyle.maxWidth,
          footerPaddingLeft: footerStyle.paddingLeft,
          footerPaddingRight: footerStyle.paddingRight,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });

      expect(metrics.footerMaxWidth).toBe('none');
      expect(Math.abs(metrics.footerLeft - metrics.headerLeft), `footer left === header left at ${width}px`).toBeLessThanOrEqual(1);
      expect(
        Math.abs((metrics.headerRight - metrics.footerRight) - metrics.scrollbarW),
        `footer right matches header right (accounting for ${metrics.scrollbarW}px scrollbar) at ${width}px`
      ).toBeLessThanOrEqual(1);
      if (width === 320) {
        expect(metrics.footerPaddingLeft, 'compact mobile footer paddingLeft at 320px').toBe('16px');
        expect(metrics.footerPaddingRight, 'compact mobile footer paddingRight at 320px').toBe('16px');
      } else {
        expect(metrics.footerPaddingLeft, `desktop footer paddingLeft matches header at ${width}px`).toBe(
          metrics.headerPaddingLeft
        );
        expect(metrics.footerPaddingRight, `desktop footer paddingRight matches header at ${width}px`).toBe(
          metrics.headerPaddingRight
        );
      }
      if (width >= 1440) {
        // Explicitly verify no longer capped at old 1200px --pub-size-layout-max
        expect(metrics.footerWidth).toBeGreaterThan(1400);
      }
      expect(metrics.overflow).toBeLessThanOrEqual(1);
    }

    // With timeline panel open at 1440px, footer still matches header edges
    await page.setViewportSize({ width: 1440, height: 860 });
    await page.goto('/?timeline=1', { waitUntil: 'load' });
    await expect
      .poll(async () => Math.round((await page.locator('#pub-time-rail').boundingBox())!.width))
      .toBe(340);

    const openMetrics = await page.evaluate(() => {
      const header = document.querySelector('header.pub-header')!.getBoundingClientRect();
      const footer = document.querySelector('footer.pub-footer')!.getBoundingClientRect();
      const scroller = document.getElementById('pub-scroller')!;
      const scrollbarW = scroller.offsetWidth - scroller.clientWidth;
      return {
        leftDiff: Math.abs(footer.left - header.left),
        rightDiff: Math.abs((header.right - footer.right) - scrollbarW),
      };
    });
    expect(openMetrics.leftDiff).toBeLessThanOrEqual(1);
    expect(openMetrics.rightDiff).toBeLessThanOrEqual(1);
  });

  test('3a. Timeline reel supports pointer/mouse drag scrubbing and commits as_of date', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?timeline=1', { waitUntil: 'load' });
    await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'true');
    await expect
      .poll(async () => Math.round((await page.locator('#pub-time-rail').boundingBox())!.width))
      .toBe(340);

    const before = await page.evaluate(() => {
      const nodes = document.getElementById('pub-nodes')!;
      const handle = document.getElementById('pub-handle')!;
      const dateEl = document.getElementById('pub-rail-date')!;
      return {
        nodesTop: nodes.getBoundingClientRect().top,
        dateText: (dateEl.textContent || '').trim(),
        valueNow: Number(handle.getAttribute('aria-valuenow')),
        valueMax: Number(handle.getAttribute('aria-valuemax')),
      };
    });
    expect(before.dateText).toBe('Today');
    expect(before.valueNow).toBe(before.valueMax);

    const trackBox = (await page.locator('#pub-track').boundingBox())!;
    const startX = trackBox.x + trackBox.width * 0.5;
    const startY = trackBox.y + trackBox.height * 0.55;

    // Drag upward by 180px to scrub back in time (even starting over entry titles)
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX, startY - 180, { steps: 12 });

    // During drag, reel shifts upward and live date/ARIA update immediately
    const midDrag = await page.evaluate(() => {
      const nodes = document.getElementById('pub-nodes')!;
      const handle = document.getElementById('pub-handle')!;
      const dateEl = document.getElementById('pub-rail-date')!;
      return {
        nodesTop: nodes.getBoundingClientRect().top,
        dateText: (dateEl.textContent || '').trim(),
        valueNow: Number(handle.getAttribute('aria-valuenow')),
        dragging: document.getElementById('pub-track')!.getAttribute('data-dragging'),
      };
    });
    expect(midDrag.dragging).toBe('true');
    expect(midDrag.nodesTop).toBeLessThan(before.nodesTop - 20);
    expect(midDrag.valueNow).toBeLessThan(before.valueNow);
    expect(midDrag.dateText).not.toBe('Today');

    await page.mouse.up();

    // After pointerup settle, page navigates to ?as_of=...&timeline=1
    await page.waitForURL(/[?&]as_of=/, { timeout: 5000 });
    await expect(page.locator('#pub-frame')).toHaveAttribute('data-past', 'true');
    await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'true');
  });

  test('3b. Timeline column supports mouse wheel scrolling (down = past, up = present) with clean bounds clamping', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?timeline=1', { waitUntil: 'load' });
    await expect
      .poll(async () => Math.round((await page.locator('#pub-time-rail').boundingBox())!.width))
      .toBe(340);

    const trackBox = (await page.locator('#pub-track').boundingBox())!;
    const cx = trackBox.x + trackBox.width * 0.5;
    const cy = trackBox.y + trackBox.height * 0.5;

    const initial = await page.evaluate(() => {
      const handle = document.getElementById('pub-handle')!;
      return {
        nodesTop: document.getElementById('pub-nodes')!.getBoundingClientRect().top,
        val: Number(handle.getAttribute('aria-valuenow')),
        min: Number(handle.getAttribute('aria-valuemin')),
        max: Number(handle.getAttribute('aria-valuemax')),
      };
    });
    expect(initial.val).toBe(initial.max);
    expect(initial.min).toBeLessThan(initial.max);

    // Wheel DOWN moves back in time
    await page.mouse.move(cx, cy);
    for (let i = 0; i < 4; i++) {
      await page.mouse.wheel(0, 100);
    }
    await expect
      .poll(async () => Number(await page.locator('#pub-handle').getAttribute('aria-valuenow')))
      .toBeLessThan(initial.max);
    const afterDown = await page.evaluate(() => ({
      nodesTop: document.getElementById('pub-nodes')!.getBoundingClientRect().top,
      dateText: (document.getElementById('pub-rail-date')!.textContent || '').trim(),
      val: Number(document.getElementById('pub-handle')!.getAttribute('aria-valuenow')),
    }));
    expect(afterDown.nodesTop).toBeLessThan(initial.nodesTop - 10);
    expect(afterDown.dateText).not.toBe('Today');

    // Wheel UP returns toward present and clamps cleanly at Now (max)
    for (let i = 0; i < 8; i++) {
      await page.mouse.wheel(0, -120);
    }
    await expect
      .poll(async () => Number(await page.locator('#pub-handle').getAttribute('aria-valuenow')))
      .toBe(initial.max);
    await expect(page.locator('#pub-rail-date')).toHaveText('Today');

    // Heavy wheel DOWN clamps cleanly at earliest entry (min)
    for (let i = 0; i < 20; i++) {
      await page.mouse.wheel(0, 120);
    }
    await expect
      .poll(async () => Number(await page.locator('#pub-handle').getAttribute('aria-valuenow')))
      .toBe(initial.min);
  });

  test('3c. Clicking a point on the timeline track AND clicking an entry node navigates to that date; keyboard & reduced-motion preserved', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?timeline=1', { waitUntil: 'load' });
    await expect
      .poll(async () => Math.round((await page.locator('#pub-time-rail').boundingBox())!.width))
      .toBe(340);

    // 1. Keyboard slider on #pub-handle updates immediately under prefers-reduced-motion
    const beforeVal = Number(await page.locator('#pub-handle').getAttribute('aria-valuenow'));
    await page.focus('#pub-handle');
    await page.keyboard.press('PageDown');
    const afterKeyVal = Number(await page.locator('#pub-handle').getAttribute('aria-valuenow'));
    expect(afterKeyVal).toBeLessThan(beforeVal);
    await page.keyboard.press('Home');
    expect(Number(await page.locator('#pub-handle').getAttribute('aria-valuenow'))).toBe(beforeVal);

    // 2. Click directly on an entry node link -> navigates to that entry's as_of date
    const secondEntryLink = page.locator('#pub-nodes li[data-strata-node="entry"] a.pub-node-link').nth(1);
    const expectedAsOf = await secondEntryLink.getAttribute('data-asof');
    expect(expectedAsOf).toBeTruthy();
    await secondEntryLink.click();
    await page.waitForURL(/[?&]as_of=/, { timeout: 5000 });
    expect(decodeURIComponent(page.url())).toContain(`as_of=${expectedAsOf}`);
    await expect(page.locator('#pub-frame')).toHaveAttribute('data-past', 'true');

    // 3. Return to Today and click an empty point on the strand lane of #pub-track (not on a link)
    await page.goto('/?timeline=1', { waitUntil: 'load' });
    await expect
      .poll(async () => Math.round((await page.locator('#pub-time-rail').boundingBox())!.width))
      .toBe(340);

    const trackBox = (await page.locator('#pub-track').boundingBox())!;
    // Click on the left strand lane (x = track.x + 24, outside .pub-node-link) near the lower half of the track
    await page.mouse.click(trackBox.x + 24, trackBox.y + trackBox.height * 0.65);

    // Immediately updates rail date & ARIA, then commits URL navigation
    await expect(page.locator('#pub-rail-date')).not.toHaveText('Today');
    await page.waitForURL(/[?&]as_of=/, { timeout: 5000 });
    await expect(page.locator('#pub-frame')).toHaveAttribute('data-past', 'true');
  });

  test('4. Public appearance boundary: default zero overhead, admin scope isolated, public scope applies live @layer user-theme tokens', async ({
    page,
  }) => {
    await resetRuntimeSettings();
    await page.setViewportSize({ width: 1280, height: 800 });

    // 1. Default state: zero custom theme style emitted on public pages
    await page.goto('/', { waitUntil: 'load' });
    await expect(page.locator('#pub-appearance-theme')).toHaveCount(0);
    const defaultAccent = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--pub-color-accent-ref-primary').trim().toUpperCase()
    );
    expect(defaultAccent).toBe('#3548C8');

    // 2. Log into admin and change ADMIN scope to warm-ink -> public site stays completely isolated
    await ensureAdminLoggedIn(page);
    await page.goto('/admin/settings/appearance', { waitUntil: 'load' });
    await page.selectOption('#setting-appearance-scope', 'admin');
    await page.selectOption('#setting-theme-pack', 'warm-ink');
    await page.click('#btn-save-settings-module');
    await expect(page.locator('#settings-status-banner')).toContainText('Saved admin appearance');

    await page.goto('/', { waitUntil: 'load' });
    await expect(page.locator('#pub-appearance-theme')).toHaveCount(0);
    const afterAdminChangeAccent = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--pub-color-accent-ref-primary').trim().toUpperCase()
    );
    expect(afterAdminChangeAccent).toBe('#3548C8');

    // 3. Change PUBLIC scope to warm-ink (#9A3412 / #FDBA74, soft radius, atkinson font) -> public site applies tokens
    await page.goto('/admin/settings/appearance', { waitUntil: 'load' });
    await page.selectOption('#setting-appearance-scope', 'public');
    await page.selectOption('#setting-theme-pack', 'warm-ink');
    await page.click('#btn-save-settings-module');
    await expect(page.locator('#settings-status-banner')).toContainText('Saved public appearance');

    await page.goto('/', { waitUntil: 'load' });
    await expect(page.locator('#pub-appearance-theme')).toHaveCount(1);
    const pubLightTokens = await page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement);
      return {
        accentRef: cs.getPropertyValue('--pub-color-accent-ref-primary').trim().toUpperCase(),
        accentPrimary: cs.getPropertyValue('--pub-color-accent-primary').trim().toUpperCase(),
        fontUi: cs.getPropertyValue('--pub-font-family-ui').trim(),
        inlineStyleCount: document.querySelectorAll('[style]').length,
      };
    });
    expect(pubLightTokens.accentRef).toBe('#9A3412');
    expect(pubLightTokens.accentPrimary).toBe('#9A3412');
    expect(pubLightTokens.fontUi).toContain('Atkinson Hyperlegible Next');
    expect(pubLightTokens.inlineStyleCount).toBe(0);

    // Dark theme also receives the AA-validated dark accent (#FDBA74)
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    const pubDarkAccent = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--pub-color-accent-ref-primary').trim().toUpperCase()
    );
    expect(pubDarkAccent).toBe('#FDBA74');

    // 4. Resetting runtime settings restores zero-overhead default state
    await resetRuntimeSettings();
    await page.goto('/', { waitUntil: 'load' });
    await expect(page.locator('#pub-appearance-theme')).toHaveCount(0);
  });
});
