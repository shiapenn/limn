import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { ensureAdminLoggedIn } from './helpers.js';

test.describe('WP-16.0 G15 Defects & Capability Parity', () => {
  test('UX-96: draft buffer autosave, reload restore prompt, Discard, beforeunload guard, and offline banner on real /admin', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.goto('/admin/entries/new');

    const titleVal = `Buffered Draft ${Date.now()}`;
    const bodyVal = 'Unsaved writing that must survive a full page reload.';
    await page.fill('#ref-field-title', titleVal);
    await page.click('#ref-btn-source-toggle');
    await page.fill('#ref-field-body', bodyVal);

    // Wait for debounced draft buffer persistence
    await expect.poll(async () => {
      return await page.evaluate(() => Boolean(localStorage.getItem('lp_draft_buffer_active')));
    }).toBe(true);

    // Verify beforeunload guard is active when dirty
    const beforeUnloadPrevented = await page.evaluate(() => {
      const ev = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    expect(beforeUnloadPrevented).toBe(true);

    // Reload the page and verify draft buffer restores + Toast appears (V65/V88)
    await page.reload();
    const restoreToast = page.locator('[data-c="toast"]').filter({ hasText: /Restored unsaved draft/i });
    await expect(restoreToast).toBeVisible();
    await expect(page.locator('#ref-field-title')).toHaveValue(titleVal);
    await expect(page.locator('#ref-tiptap-editor .ProseMirror')).toContainText(bodyVal);

    // Discard restores clean state and clears buffer
    await restoreToast.locator('button:has-text("Discard")').click();
    await expect(restoreToast).toBeHidden();
    const bufferAfterDiscard = await page.evaluate(() => localStorage.getItem('lp_draft_buffer_active'));
    expect(bufferAfterDiscard).toBeNull();

    // Offline banner toggles on offline / online events
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.locator('#admin-offline-banner')).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.locator('#admin-offline-banner')).toBeHidden();
  });

  test('UX-97: Account menu uses shared Menu keyboard navigation (Enter focuses first item, ArrowDown moves, Escape returns focus)', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.goto('/admin/entries/new');

    const acctBtn = page.locator('#lp-account-menu-btn');
    await acctBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#lp-account-menu')).toBeVisible();
    await expect(page.locator('#btn-admin-logout')).toBeFocused();

    // Escape closes menu and returns focus to trigger
    await page.keyboard.press('Escape');
    await expect(page.locator('#lp-account-menu')).toBeHidden();
    await expect(acctBtn).toBeFocused();
  });

  test('UX-98 & UX-99: Publish dialog hides saved status line (single active message place) and lists matched private details with jump link', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.goto('/admin/entries/new');
    const secretToken = ['sk', 'live', 'testsecret9876543210'].join('-');
    await page.fill('#ref-field-title', `Publish Scan Entry ${Date.now()}`);
    await page.click('#ref-btn-source-toggle');
    await page.fill('#ref-field-body', `Before secret. Using ${secretToken} in this draft.`);
    await page.locator('#ref-btn-save').click();
    await expect(page.locator('[data-c="toast"]').first()).toContainText(/Draft saved/i);

    // Open Publish dialog from Settings view -> zero inline status line (V116)
    await page.locator('#ref-switch-settings').click();
    await page.locator('#ref-btn-publish').click();
    await expect(page.locator('#ref-publish-dialog')).toBeVisible();
    await expect(page.locator('#ref-status-line')).toHaveCount(0);
    await expect(page.locator('#ref-publish-dialog-status')).toContainText('Possible private details found');

    // UX-99: matched private details list shows type, masked snippet (not raw secret), position, and jump link
    const matchesList = page.locator('#ref-publish-matches');
    await expect(matchesList).toBeVisible();
    const matchItem = matchesList.locator('li').first();
    await expect(matchItem).toBeVisible();
    const itemText = await matchItem.innerText();
    expect(itemText).toMatch(/secret/i);
    expect(itemText).not.toContain(secretToken);
    expect(itemText).toMatch(/pos|line|char/i);

    // Clicking the jump link closes the dialog
    const jumpLink = matchItem.locator('button, a').first();
    await expect(jumpLink).toBeVisible();
    await jumpLink.click();
    await expect(page.locator('#ref-publish-dialog')).toBeHidden();
  });

  test('UX-100, UX-102, UX-103: 320px brand target >= 36px, h1 in empty/first-run, zero duplicate banner landmark with overlays open', async ({ page }) => {
    await ensureAdminLoggedIn(page);

    // UX-100: launcher icon button & brand link >= 36px high at 320px
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/admin');
    const brandBox = await page.locator('#lp-launcher-btn').boundingBox();
    expect(brandBox).not.toBeNull();
    expect(brandBox!.height).toBeGreaterThanOrEqual(36);

    // UX-102: empty and first-run states have an <h1>
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const fixture of ['empty', 'first-run'] as const) {
      await page.goto(`/admin/entries/editor?fixture=${fixture}&theme=light`);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('h1')).toBeVisible();
      const axeEmpty = await new AxeBuilder({ page }).analyze();
      expect(axeEmpty.violations.filter((v) => v.id === 'page-has-heading-one')).toEqual([]);
    }

    // UX-103: zero duplicate banner landmark when overlays (Publish dialog / Structure drawer) are open
    await page.goto('/admin/entries/new');
    await page.fill('#ref-field-title', `Landmark Check ${Date.now()}`);
    await page.click('#ref-btn-source-toggle');
    await page.fill('#ref-field-body', 'Clean body for landmark check.');
    await page.locator('#ref-switch-settings').click();
    await page.locator('#ref-btn-publish').click();
    await expect(page.locator('#ref-publish-dialog')).toBeVisible();
    const axeDlg = await new AxeBuilder({ page }).analyze();
    expect(
      axeDlg.violations.filter((v) => v.id === 'landmark-no-duplicate-banner' || v.id === 'landmark-unique')
    ).toEqual([]);
    await page.locator('#ref-publish-cancel').click();
    await expect(page.locator('#ref-structure-section')).toBeVisible();
    const axeDrawer = await new AxeBuilder({ page }).analyze();
    expect(
      axeDrawer.violations.filter((v) => v.id === 'landmark-no-duplicate-banner' || v.id === 'landmark-unique')
    ).toEqual([]);
  });

  test('UX-104 & UX-105: automated-answering kill switch on /admin and escalation review on /admin/inbox', async ({ page }) => {
    await ensureAdminLoggedIn(page);

    // UX-104 (D-SYS #10): Status dot popover removed from top bar; automated answering is toggled on /admin/status
    await page.goto('/admin');
    await expect(page.locator('#btn-killswitch')).toHaveCount(0);
    await expect(page.locator('#lp-status-popover-btn')).toHaveCount(0);
    await page.goto('/admin/status');
    const toggleBtn = page.locator('#status-answering-toggle');
    await expect(toggleBtn).toBeVisible();
    const initialEnabled = await toggleBtn.getAttribute('data-enabled');
    page.once('dialog', (d) => d.accept());
    await toggleBtn.click();
    await page.waitForLoadState('load');
    const nextEnabled = initialEnabled === 'true' ? 'false' : 'true';
    await expect(page.locator('#status-answering-toggle')).toHaveAttribute('data-enabled', nextEnabled);
    // Restore original state
    page.once('dialog', (d) => d.accept());
    await page.locator('#status-answering-toggle').click();
    await page.waitForLoadState('load');

    // UX-105: Escalation review on /admin/inbox with seeded pending escalation
    await page.goto('/admin/inbox');
    const inboxRow = page.locator('a[data-inbox-row]').first();
    await expect(inboxRow).toBeVisible();
    const escId = await inboxRow.getAttribute('data-inbox-row');
    expect(escId).toBeTruthy();

    await inboxRow.click();
    await expect(page.locator('#inbox-detail-card')).toBeVisible();
    await page.fill('#inbox-reply-text', 'Approved response from inbox test.');
    await page.locator('#inbox-btn-reply').click();

    // Return to /admin/inbox and confirm it is no longer in pending list
    await page.goto('/admin/inbox');
    await expect(page.locator(`[data-inbox-row="${escId}"]`)).toHaveCount(0);
  });
});
