import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn, resetRuntimeSettings } from './helpers.js';

test.describe('Ask Flow, Provider Disclosure & Extractive Degradation E2E (Spec §10.8, §13.5, 20261021-AI-01)', () => {
  test.afterAll(async () => { await resetRuntimeSettings().catch(() => {}); });
  test('1. /ask redirects to Home with Ask panel open and query textarea visible', async ({ page }) => {
    await page.goto('/ask');
    await expect(page).toHaveURL(/\/\?ask=1/);
    await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'true');
    await expect(page.locator('#pub-ask-panel-q')).toBeVisible();
    await expect(page.locator('#pub-ask-panel-submit')).toBeVisible();
  });

  test('2. Live unconfigured Ask degrades to extractive mode with disclosure and citations', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.evaluate(async () => {
      const csrf = sessionStorage.getItem('lp_csrf_token');
      await fetch('/api/settings/routing', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf || '' },
        body: JSON.stringify({ automatedAnsweringEnabled: true, simulatedDegradationMode: 'normal' }),
      });
      const res = await fetch('/api/seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf || '' },
      });
      if (!res.ok) throw new Error('Failed to seed demo portfolio: ' + res.status);
    });

    await page.goto('/?ask=1');
    await page.fill('#pub-ask-panel-q', 'What did you use to replace Redis distributed locks?');
    await page.click('#pub-ask-panel-submit');

    const results = page.locator('#pub-ask-thread');
    await expect(results).toContainText(
      "Showing excerpts from the owner's records. Automated answers are paused for now.",
      { timeout: 10000 }
    );
    await expect(results.locator('ul li').first()).toBeVisible();
  });

  test('3. Synthesized answer displays provider disclosure line in the UI (Spec §13.5)', async ({ page }) => {
    await page.route('**/api/ask', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tier: 'tier1',
          queryClass: 'lookup',
          answer: 'We migrated our primary transactional database to PostgreSQL 16 with pgvector.',
          citations: [
            {
              citationId: 1,
              slug: 'migrating-to-postgres',
              title: 'Migrating to Postgres',
              text: 'We migrated to Postgres with zero downtime.',
            },
          ],
          verificationPassed: true,
          degradationStep: 'normal',
          basis: 'Based on 1 entries from the owner\'s records.',
          provider_disclosure: 'Automated answer synthesized with Groq Cloud (llama-3.3-70b-versatile) from owner records.',
          aiDisclosure: 'Automated answer synthesized with Groq Cloud (llama-3.3-70b-versatile) from owner records.',
        }),
      });
    });

    await page.goto('/?ask=1');
    await page.fill('#pub-ask-panel-q', 'What database did you migrate to?');
    await page.click('#pub-ask-panel-submit');

    const results = page.locator('#pub-ask-thread');
    await expect(results).toContainText('Automated answer synthesized with Groq Cloud', { timeout: 10000 });
    await expect(results).toContainText('We migrated our primary transactional database to PostgreSQL 16 with pgvector.');
    await expect(results.locator('ul li').first()).toContainText('Migrating to Postgres');
  });
});
