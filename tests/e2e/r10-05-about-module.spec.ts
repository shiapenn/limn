import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn, resetRuntimeSettings } from './helpers.js';

test.describe.serial('R10-05: About module (D1), Home nav move, V60 /now & /uses removal, and 6-tab Site pages config', () => {
  test.beforeAll(async () => {
    await resetRuntimeSettings().catch(() => {});
  });
  test.afterAll(async () => {
    await resetRuntimeSettings().catch(() => {});
  });

  test('1. Admin launcher places Home directly above About in Write (not duplicated in Configure) and Home says Featured entries count', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.goto('/admin');

    await page.click('#lp-launcher-btn');
    const launcher = page.locator('#lp-launcher-panel');
    await expect(launcher).toBeVisible();

    const writeGroup = launcher.locator('.lp-launcher-group', {
      has: page.locator('.lp-launcher-heading', { hasText: /^Write$/ }),
    });
    const configGroup = launcher.locator('.lp-launcher-group', {
      has: page.locator('.lp-launcher-heading', { hasText: /^Configure$/ }),
    });

    const writeLabels = await writeGroup.locator('a.lp-launcher-item span').allTextContents();
    const homeIdx = writeLabels.indexOf('Home');
    const aboutIdx = writeLabels.indexOf('About');
    expect(homeIdx).toBeGreaterThanOrEqual(0);
    expect(aboutIdx).toBe(homeIdx + 1);
    expect(writeLabels).not.toContain('Pages');

    await expect(writeGroup.locator('a.lp-launcher-item[href="/admin/settings/home"]')).toHaveCount(1);
    await expect(writeGroup.locator('a.lp-launcher-item[href="/admin/pages"]')).toHaveCount(1);

    // Home must NOT be duplicated in Configure; Site pages IS in Configure
    await expect(configGroup.locator('a.lp-launcher-item[href="/admin/settings/home"]')).toHaveCount(0);
    await expect(configGroup.locator('a.lp-launcher-item[href="/admin/settings/pages"]')).toContainText('Site pages');

    // Clicking Home opens /admin/settings/home with "Featured entries count"
    await writeGroup.locator('a.lp-launcher-item[href="/admin/settings/home"]').click();
    await expect(page).toHaveURL(/\/admin\/settings\/home$/);
    await expect(page.locator('label[for="setting-home-featured-count"]')).toHaveText('Featured entries count');
    await expect(page.locator('label[for="setting-home-recent-count"]')).toHaveText('Recent entries count');
  });

  test('2. About module has Content (About/Now/Uses + single Save) and Revision history (Current + delete non-current) with toasts', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.goto('/admin/pages');

    await expect(page.locator('h1')).toHaveText('About');
    await expect(page.locator('.lp-page-description')).toHaveText('Edit the About page.');

    // Two tabs: Content (selected) and Revision history
    await expect(page.locator('[role="tab"]')).toHaveCount(2);
    await expect(page.locator('#about-tab-content')).toHaveText('Content');
    await expect(page.locator('#about-tab-content')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#about-tab-history')).toHaveText('Revision history');
    await expect(page.locator('#about-tab-history')).toHaveAttribute('aria-selected', 'false');

    // Three fields on one page with specified helper/placeholder texts
    await expect(page.locator('#about-field-about')).toHaveAttribute('placeholder', 'Introduce yourself.');
    await expect(page.locator('#about-field-now')).toHaveAttribute('placeholder', 'What I am currently focused on.');
    await expect(page.locator('#about-field-uses')).toHaveAttribute('placeholder', 'Tools, stack, and hardware I rely on.');

    // Saving when all three fields are empty emits danger toast
    await page.fill('#about-field-about', '   ');
    await page.fill('#about-field-now', '');
    await page.fill('#about-field-uses', '');
    await page.click('#btn-save-page-section');
    await expect(page.locator('#about-field-about')).toHaveAttribute('aria-invalid', 'true');
    await expect(
      page.locator('#lp-toast-region [data-c="toast"][data-tone="danger"]', { hasText: 'Content cannot be empty.' })
    ).toBeVisible();

    // Save revision 1 with About + Now + Uses
    await page.fill('#about-field-about', 'First version **systems engineer** bio.');
    await page.fill('#about-field-now', 'Focusing on distributed storage.');
    await page.fill('#about-field-uses', '- TypeScript\n- PostgreSQL');
    await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.click('#btn-save-page-section')]);
    await expect(
      page.locator('#lp-toast-region [data-c="toast"][data-tone="success"]', { hasText: 'Saved revision.' })
    ).toBeVisible();

    // Save revision 2 with About + Now populated and Uses cleared (so Uses will be hidden on public /about)
    await page.fill('#about-field-about', 'Second version **principal architect** bio.');
    await page.fill('#about-field-now', 'Shipping *Round 10* polish.');
    await page.fill('#about-field-uses', '');
    await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.click('#btn-save-page-section')]);
    await expect(
      page.locator('#lp-toast-region [data-c="toast"][data-tone="success"]', { hasText: 'Saved revision.' })
    ).toBeVisible();

    // Switch to Revision history tab
    await page.click('#about-tab-history');
    await expect(page).toHaveURL(/\/admin\/pages\?tab=history/);
    await expect(page.locator('#about-panel-history')).toBeVisible();

    // Reloading preserves active tab
    await page.reload();
    await expect(page.locator('#about-tab-history')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#about-panel-history')).toBeVisible();

    const revItems = page.locator('#pages-revisions-list [data-c="Item"]');
    await expect(revItems).toHaveCount(2);

    // Newest revision marked Current, no Delete button
    await expect(revItems.nth(0)).toContainText('Current');
    await expect(revItems.nth(0).locator('[data-delete-revision-id]')).toHaveCount(0);

    // Older revision has no status label and has a Delete button
    await expect(revItems.nth(1).locator('[data-c="StatusLabel"]')).toHaveCount(0);
    const deleteBtn = revItems.nth(1).locator('[data-delete-revision-id]');
    await expect(deleteBtn).toHaveCount(1);
    await expect(deleteBtn).toContainText('Delete');

    // Delete older revision -> toast + row removed + persists across reload
    await deleteBtn.click();
    await expect(
      page.locator('#lp-toast-region [data-c="toast"][data-tone="success"]', { hasText: 'Revision deleted.' })
    ).toBeVisible();
    await expect(revItems).toHaveCount(1);

    await page.reload();
    await expect(page.locator('#pages-revisions-list [data-c="Item"]')).toHaveCount(1);
    await expect(page.locator('#pages-revisions-list [data-c="Item"]').first()).toContainText('Current');
  });

  test('3. Public /about renders Markdown for non-empty fields, hides empty fields, and /now & /uses return 404 (V60)', async ({
    page,
    request,
  }) => {
    // Uses was cleared in test 2, so About and Now render and Uses is hidden
    await page.goto('/about');
    await expect(page.locator('[data-about-section="about"] strong')).toHaveText('principal architect');
    await expect(page.locator('[data-about-section="now"] h2')).toHaveText('Now');
    await expect(page.locator('[data-about-section="now"] em')).toHaveText('Round 10');
    await expect(page.locator('[data-about-section="uses"]')).toHaveCount(0);

    // Populate Uses and confirm all 3 sections now render on /about
    await ensureAdminLoggedIn(page);
    await page.goto('/admin/pages');
    await page.fill('#about-field-uses', '- Helix editor\n- PostgreSQL 16');
    await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.click('#btn-save-page-section')]);

    await page.goto('/about');
    await expect(page.locator('[data-about-section="about"]')).toBeVisible();
    await expect(page.locator('[data-about-section="now"]')).toBeVisible();
    await expect(page.locator('[data-about-section="uses"] h2')).toHaveText('Uses');
    await expect(page.locator('[data-about-section="uses"] li')).toHaveCount(2);

    // V60: /now and /uses return 404 everywhere and are absent from sitemap.xml
    const nowRes = await request.get('/now');
    expect(nowRes.status()).toBe(404);
    const usesRes = await request.get('/uses');
    expect(usesRes.status()).toBe(404);

    const sitemapText = await (await request.get('/sitemap.xml')).text();
    expect(sitemapText).toContain('/about</loc>');
    expect(sitemapText).not.toContain('/now</loc>');
    expect(sitemapText).not.toContain('/uses</loc>');
  });

  test('4. Six-tab Site pages config at /admin/settings/pages avoids duplicate editing and persists Work/Writing/Build/Book', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await page.goto('/admin/settings/pages');

    await expect(page.locator('h1')).toHaveText('Site pages');
    const tabs = page.locator('#settings-pages-config [role="tab"]');
    await expect(tabs).toHaveCount(6);
    expect(await tabs.allTextContents()).toEqual(['Home', 'About', 'Work', 'Writing', 'Build', 'Book']);

    // Home tab: read-only summary + link, zero inputs
    await expect(page.locator('#pages-config-panel-home')).toBeVisible();
    await expect(page.locator('#pages-config-panel-home input, #pages-config-panel-home textarea, #pages-config-panel-home select')).toHaveCount(0);
    await expect(page.locator('#btn-edit-home-settings')).toHaveAttribute('href', '/admin/settings/home');

    // About tab: read-only summary + link, zero inputs
    await page.click('#pages-config-tab-about');
    await expect(page.locator('#pages-config-panel-about')).toBeVisible();
    await expect(page.locator('#pages-config-panel-about input, #pages-config-panel-about textarea, #pages-config-panel-about select')).toHaveCount(0);
    await expect(page.locator('#btn-edit-about-page')).toHaveAttribute('href', '/admin/pages');
    await expect(page.locator('#pages-config-about-summary')).toContainText('principal architect');

    // Work tab: edit & save
    await page.click('#pages-config-tab-work');
    await page.fill('#setting-pages-work-intro', 'Selected architecture case studies.');
    await page.click('#btn-save-pages-work');
    await expect(
      page.locator('#lp-toast-region [data-c="toast"][data-tone="success"]', { hasText: 'Saved.' })
    ).toBeVisible();

    // Writing tab: edit & save
    await page.click('#pages-config-tab-writing');
    await page.fill('#setting-pages-writing-intro', 'Long-form essays and engineering notes.');
    await page.click('#btn-save-pages-writing');
    await expect(
      page.locator('#lp-toast-region [data-c="toast"][data-tone="success"]', { hasText: 'Saved.' })
    ).toBeVisible();

    // Build tab: edit intro + masonry columns (1-4) & save
    await page.click('#pages-config-tab-build');
    await page.fill('#setting-pages-build-intro', 'Tools and experiments built in the open.');
    await page.selectOption('#setting-pages-build-masonry', '3');
    await page.click('#btn-save-pages-build');
    await expect(
      page.locator('#lp-toast-region [data-c="toast"][data-tone="success"]', { hasText: 'Saved.' })
    ).toBeVisible();

    // Book tab: edit & save
    await page.click('#pages-config-tab-book');
    await page.fill('#setting-pages-book-intro', 'Schedule a focused architecture review.');
    await page.click('#btn-save-pages-book');
    await expect(
      page.locator('#lp-toast-region [data-c="toast"][data-tone="success"]', { hasText: 'Saved.' })
    ).toBeVisible();

    // Reload on Build tab and confirm persisted values
    await page.goto('/admin/settings/pages?tab=build');
    await expect(page.locator('#pages-config-tab-build')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#setting-pages-build-intro')).toHaveValue('Tools and experiments built in the open.');
    await expect(page.locator('#setting-pages-build-masonry')).toHaveValue('3');

    await page.click('#pages-config-tab-work');
    await expect(page.locator('#setting-pages-work-intro')).toHaveValue('Selected architecture case studies.');
    await page.click('#pages-config-tab-writing');
    await expect(page.locator('#setting-pages-writing-intro')).toHaveValue('Long-form essays and engineering notes.');
    await page.click('#pages-config-tab-book');
    await expect(page.locator('#setting-pages-book-intro')).toHaveValue('Schedule a focused architecture review.');
  });
});
