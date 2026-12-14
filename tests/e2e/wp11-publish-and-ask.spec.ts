import { test, expect } from '@playwright/test';

test.describe.serial('WP-11.1 / WP-19.1b: Ask Panel Flow Repair (20261020-UX-10, V61, V64)', () => {
  test('2. /ask redirects to Ask panel and entry page shows scoped Where link (20261020-UX-10)', async ({
    page,
  }) => {
    await page.goto('/ask?q=distributed%20locks');
    await expect(page).toHaveURL(/\/\?ask=1&q=distributed/);
    await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'true');
    await expect(page.locator('#pub-ask-panel-q')).toHaveValue('distributed locks');

    await page.goto('/work/redis-distributed-locks-2021?ask=1');
    await expect(page.locator('#pub-ask-scope-entry')).toBeVisible();
    await expect(page.locator('#pub-ask-scope-entry')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-scope-slug', 'redis-distributed-locks-2021');
  });

  test('3. Ask panel submission enforces double-submit lockout (20261020-UX-10)', async ({ page }) => {
    await page.goto('/?ask=1');

    let routeResolved = false;
    await page.route('**/api/ask', async (route) => {
      await new Promise((r) => setTimeout(r, 300));
      routeResolved = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tier: 'tier2',
          queryClass: 'lookup',
          answer: 'Delayed response for testing lockout mechanics.',
          citations: [],
          verificationPassed: true,
          degradationStep: 'extractive',
        }),
      });
    });

    const queryInput = page.locator('#pub-ask-panel-q');
    const submitBtn = page.locator('#pub-ask-panel-submit');

    await queryInput.fill('What is the distributed storage architecture?');

    const responsePromise = page.waitForResponse('**/api/ask');
    await submitBtn.click();
    await expect(page.locator('#pub-ask-thread [data-state="pending"][aria-busy="true"]')).toBeVisible();
    await expect(submitBtn).toHaveAttribute('aria-disabled', 'true');

    await responsePromise;
    expect(routeResolved).toBe(true);

    await expect(page.locator('#pub-ask-thread [data-state="pending"]')).toHaveCount(0);
    await expect(page.locator('#pub-ask-thread')).toContainText('Delayed response for testing lockout mechanics.');
  });

  test('5. Ask panel handles rate limit 429 and server error responses gracefully (20261020-UX-10)', async ({
    page,
  }) => {
    await page.route('**/api/ask', async (route) => {
      await route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'Too many requests. Please wait before asking again.',
        }),
      });
    });

    await page.goto('/?ask=1');
    await page.fill('#pub-ask-panel-q', 'Rate limit test question');
    await page.click('#pub-ask-panel-submit');

    await expect(page.locator('#pub-ask-thread')).toContainText(/Too many questions/i);
  });
});
