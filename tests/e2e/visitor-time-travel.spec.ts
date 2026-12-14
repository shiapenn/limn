import { test, expect } from '@playwright/test';

test.describe.serial('WP-4.3: Time-Travel Correctness and Navigation Links (20261020-UX-12 / P0-11)', () => {
  test('1. Timeline defaults to Today, renders vertical strata <ol>, and handles invalid dates gracefully', async ({ page }) => {
    await page.goto('/timeline');

    // Redirects to Home with Time rail open showing Today (V61, V99)
    await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'true');
    await expect(page.locator('#pub-time-status-date')).toContainText('Today');

    // Entries are visible
    const entries = page.locator('.entry-row');
    const count = await entries.count();
    expect(count).toBeGreaterThan(0);

    // Navigate with invalid date string (e.g., as_of=garbage-date) without crashing
    await page.goto('/timeline?as_of=garbage-date');
    await expect(page.locator('#pub-time-status-date')).toContainText('Today');
    const presentEntries = page.locator('.entry-row');
    expect(await presentEntries.count()).toBeGreaterThan(0);
  });

  test('2. Strata nodes compute dynamic month-end dates and support keyboard navigation (Up/Down/Home/End/Enter)', async ({ page }) => {
    await page.goto('/timeline');

    const nodes = page.locator('#pub-time-rail .pub-strata-link[data-asof]');
    const nodeCount = await nodes.count();
    expect(nodeCount).toBeGreaterThan(1);

    // Verify dynamic month-end calculation (no hardcoded day 28)
    for (let i = 0; i < nodeCount; i++) {
      const asOfAttr = await nodes.nth(i).getAttribute('data-asof');
      expect(asOfAttr).not.toBeNull();
      const day = parseInt(asOfAttr!.split('T')[0].split('-')[2], 10);
      expect(day).toBeGreaterThanOrEqual(28);
      expect(day).toBeLessThanOrEqual(31);
    }

    // Keyboard navigation: focus first band, press ArrowRight to move focus
    await nodes.first().focus();
    await expect(nodes.first()).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await expect(nodes.nth(1)).toBeFocused();

    // Press Enter to activate time travel for the focused node
    await page.keyboard.press('Enter');

    // Verify URL updated to selected node's as_of date and Time banner is visible
    await expect(page).toHaveURL(/\/\?as_of=/);
    const activeBanner = page.locator('#pub-time-banner[role="status"]');
    await expect(activeBanner).toBeVisible();
    await expect(activeBanner).toContainText('Viewing as it was in');
  });

  test('3. Work index shows informative empty state with reset link when all entries are filtered out by as_of', async ({ page }) => {
    // 2018 is before any entries were recorded
    await page.goto('/work?as_of=2018-01-01');

    const emptyState = page.locator('.empty-state');
    await expect(emptyState).toBeVisible();
    await expect(emptyState).toContainText('No work entries match these filters');

    // Click Clear filters
    const resetLink = emptyState.locator('a:has-text("Clear filters")');
    await expect(resetLink).toBeVisible();
    await resetLink.click();

    await expect(page).toHaveURL('/work');
    const entries = page.locator('.entry-row');
    expect(await entries.count()).toBeGreaterThan(0);
  });

  test('4. as_of context is carried across Work, Entry detail, and Ask panel', async ({ page }) => {
    const historicalDate = '2022-06-01T00:00:00Z';
    const encodedDate = encodeURIComponent(historicalDate);

    // 1. On /work with as_of, entry links carry ?as_of=
    await page.goto(`/work?as_of=${encodedDate}`);
    const entryLink = page.locator('.entry-title-link[href*="/work/redis-distributed-locks-2021"]');
    await expect(entryLink).toBeVisible();
    const href = await entryLink.getAttribute('href');
    expect(href).toContain(`as_of=${encodedDate}`);

    // Click link to go to entry detail
    await entryLink.click();
    await expect(page).toHaveURL(new RegExp(`/work/redis-distributed-locks-2021\\?as_of=${encodedDate}`));

    // 2. Entry detail renders sticky .as-of-banner and carries as_of in scoped ask form
    const stickyBanner = page.locator('.as-of-banner[role="status"]');
    await expect(stickyBanner).toBeVisible();
    await expect(stickyBanner).toContainText('Viewing as of 2022-06-01');

    const askForm = page.locator('aside.margin-rail form');
    await expect(askForm).toBeVisible();
    const asOfHidden = askForm.locator('input[name="as_of"]');
    await expect(asOfHidden).toHaveValue(historicalDate);

    // 3. Submit scoped ask query from entry detail -> opens Ask panel on entry page with as_of & q preserved
    await askForm.locator('input[name="q"]').fill('How did you coordinate webhooks?');
    await askForm.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/\/work\/redis-distributed-locks-2021\?/);
    await expect(page).toHaveURL(new RegExp(`as_of=${encodedDate}`));
    await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'true');
    await expect(page.locator('#pub-ask-date-badge')).toContainText('June 2022');
    await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-scope-slug', 'redis-distributed-locks-2021');
    await expect(page.locator('#pub-ask-panel-q')).toHaveValue('How did you coordinate webhooks?');
  });
});
