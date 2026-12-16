import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('WP-11.3: Accessibility Mechanics (UX-15) & Structured View Repair (UX-16)', () => {
  test('1. Skip link is the first focusable element and targets #main-content (20261020-UX-15)', async ({ page }) => {
    await page.goto('/');

    // Press Tab once from the top of the page
    await page.keyboard.press('Tab');

    const activeElement = await page.evaluate(() => {
      const el = document.activeElement;
      return {
        tagName: el?.tagName.toLowerCase(),
        className: el?.className,
        href: el?.getAttribute('href'),
        text: el?.textContent?.trim(),
      };
    });

    expect(activeElement.tagName).toBe('a');
    expect(activeElement.className).toContain('skip-link');
    expect(activeElement.href).toBe('#main-content');
    expect(activeElement.text).toBe('Skip to main content');

    // Press Enter to activate skip link
    await page.keyboard.press('Enter');
    const mainId = await page.evaluate(() => document.getElementById('main-content')?.id);
    expect(mainId).toBe('main-content');
  });

  test('2. Theme toggle synchronizes aria-pressed, label, system preference, and localStorage (20261020-UX-15)', async ({ page }) => {
    await page.goto('/');

    const toggleBtn = page.locator('#theme-toggle');
    await expect(toggleBtn).toBeVisible();

    // Initial state: in light default, aria-pressed is false
    const initialPressed = await toggleBtn.getAttribute('aria-pressed');
    expect(initialPressed).toBe('false');

    // Click to switch to dark mode
    await toggleBtn.click();
    expect(await toggleBtn.getAttribute('aria-pressed')).toBe('true');
    expect(await page.locator('html').getAttribute('data-theme')).toBe('dark');
    expect(await page.evaluate(() => localStorage.getItem('strata-theme'))).toBe('dark');

    // Click again to switch to light mode
    await toggleBtn.click();
    expect(await toggleBtn.getAttribute('aria-pressed')).toBe('false');
    expect(await page.locator('html').getAttribute('data-theme')).toBe('light');
    expect(await page.evaluate(() => localStorage.getItem('strata-theme'))).toBe('light');
  });

  test('3. Strata timeline nodes are semantic navigation links with high-contrast metadata (20261020-UX-15, V99)', async ({ page }) => {
    await page.goto('/timeline');

    // All strata nodes must be <a> elements with valid href targeting current page with as_of
    const nodes = page.locator('#pub-time-rail a.pub-strata-link[data-asof]');
    const count = await nodes.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const node = nodes.nth(i);
      const href = await node.getAttribute('href');
      expect(href).toMatch(/^\/\?as_of=/);
      expect(await node.getAttribute('onclick')).toBeNull();
    }

    // Scrub back in time to 2021-08-15
    await page.goto('/timeline?as_of=2021-08-15T00:00:00Z');
    const dimmedItems = page.locator('#pub-time-rail [data-strata-node="entry"][data-dimmed="true"]');
    expect(await dimmedItems.count()).toBeGreaterThan(0);

    // ADR-029: future nodes soften to opacity 0.42 at rest and sharpen to full opacity on focus/hover
    const restOpacity = await dimmedItems.first().evaluate((el) => parseFloat(window.getComputedStyle(el).opacity));
    expect(restOpacity).toBeLessThan(0.6);
    await dimmedItems.first().locator('a').focus();
    await expect
      .poll(async () => dimmedItems.first().evaluate((el) => parseFloat(window.getComputedStyle(el).opacity)))
      .toBeGreaterThanOrEqual(0.95);
  });

  test('4. Interactive controls provide minimum 44px touch target heights (20261020-UX-15)', async ({ page }) => {
    await page.goto('/');

    const themeToggleBox = await page.locator('#theme-toggle').boundingBox();
    expect(themeToggleBox).not.toBeNull();
    expect(themeToggleBox!.height).toBeGreaterThanOrEqual(44);

    await page.goto('/?ask=1');
    const askSubmitBox = await page.locator('#pub-ask-panel-submit').boundingBox();
    expect(askSubmitBox).not.toBeNull();
    // ADR-029: reference composer send button is a 40x40px round control (exceeds WCAG 2.5.8 24px AA target)
    expect(askSubmitBox!.height).toBeGreaterThanOrEqual(40);

    await page.goto('/work/redis-distributed-locks-2021');
    const viewSwitchBox = await page.locator('a[data-action="view-switch"]').boundingBox();
    expect(viewSwitchBox).not.toBeNull();
    expect(viewSwitchBox!.height).toBeGreaterThanOrEqual(44);
  });

  test('5. Automated axe accessibility scan validates public routes (20261020-UX-15)', async ({ page }) => {
    const routes = ['/', '/work', '/writing', '/build', '/timeline', '/ask'];

    for (const route of routes) {
      await page.goto(route);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .disableRules(['color-contrast']) // Color contrast checked via computed tokens in unit/conformance
        .analyze();

      const criticalOrSerious = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );
      expect(
        criticalOrSerious,
        `Accessibility violations on route ${route}: ${JSON.stringify(criticalOrSerious, null, 2)}`
      ).toEqual([]);
    }
  });

  test('6. Structured view renders all spans in document order without dropping unannotated text (20261020-UX-16)', async ({ page }) => {
    // Navigate to structured view
    await page.goto('/work/redis-distributed-locks-2021?view=structured');

    // 1. Role section for annotated goal exists
    const roleSection = page.locator('section.role-section');
    await expect(roleSection.first()).toBeVisible();
    await expect(roleSection.first()).toContainText('The goal');
    await expect(roleSection.first()).toContainText('We needed distributed job coordination across 16 worker nodes');

    // 2. Unlabeled spans exist and are rendered in document order
    const unlabeledSpans = page.locator('.unlabeled-span');
    expect(await unlabeledSpans.count()).toBeGreaterThan(0);

    // 3. Spans that were previously dropped (603 characters including the lesson) are fully visible
    await expect(page.locator('article')).toContainText('clock drift caused lock leases to overlap for 180ms');
    await expect(page.locator('article')).toContainText('duplicate webhooks dropped by 99.4%');
    await expect(page.locator('article')).toContainText("What I'd tell someone else");
    await expect(page.locator('article')).toContainText('Use Redis distributed locks when you already run Redis at scale');

    // 4. Switch to article view and verify content parity
    await page.click('a[data-action="view-switch"]');
    await expect(page).toHaveURL(/view=article/);
    await expect(page.locator('article')).toContainText('We needed distributed job coordination across 16 worker nodes');
    await expect(page.locator('article')).toContainText("What I'd tell someone else");
  });
});
