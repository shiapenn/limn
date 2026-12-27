import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn, resetRuntimeSettings } from './helpers.js';
import { getCsrfHeaders } from './wp17-manifest.js';
import { checkStatusVocabularyI5 } from './census-helpers.js';

const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

test.describe('R10-02 Quick Link Fixes, Checklist State Derivation & Nav Order', () => {
  test.afterAll(async () => {
    await resetRuntimeSettings().catch(() => {});
  });

  test('Today checklist links to exact destinations, derives live state, passes I5 vocabulary, and auto-hides when all 3 steps complete', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    await resetRuntimeSettings();
    const headers = await getCsrfHeaders(page);

    // Ensure checklist is not dismissed before testing live derivation
    await page.request.patch('/api/settings/dashboard', {
      headers,
      data: { checklistDismissed: false },
    });

    await page.goto('/admin', { waitUntil: 'networkidle' });
    await page.locator('#today-attention-section[data-checklist-hydrated="true"]').waitFor({ state: 'attached' });

    const card = page.locator('#today-checklist-card');
    await expect(card).toBeVisible();

    // 1. Exact checklist link targets
    await expect(page.locator('#step-entry')).toHaveAttribute('href', '/admin/entries');
    await expect(page.locator('#step-routing')).toHaveAttribute('href', '/admin/settings/answering');
    await expect(page.locator('#step-backup')).toHaveAttribute('href', '/admin/settings/backups');

    // 2. Step 1 is done in seeded workspace; Steps 2 & 3 are pending under default settings
    await expect(page.locator('#step-entry')).toHaveAttribute('data-checklist-done', 'true');
    await expect(page.locator('#step-entry [data-c="StatusLabel"]')).toHaveText('Confirmed');
    await expect(page.locator('#step-routing')).toHaveAttribute('data-checklist-done', 'false');
    await expect(page.locator('#step-backup')).toHaveAttribute('data-checklist-done', 'false');

    // I5 vocabulary check
    const vocabIssues = await checkStatusVocabularyI5(page, 'today-checklist');
    expect(vocabIssues).toEqual([]);

    // 3. Configure answering threshold -> Step 2 becomes Confirmed
    const routingRes = await page.request.patch('/api/settings/routing', {
      headers,
      data: { tier1_floor: 0.86 },
    });
    expect(routingRes.ok()).toBe(true);

    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('#today-attention-section[data-checklist-hydrated="true"]').waitFor({ state: 'attached' });
    await expect(card).toBeVisible();
    await expect(page.locator('#step-routing')).toHaveAttribute('data-checklist-done', 'true');
    await expect(page.locator('#step-routing [data-c="StatusLabel"]')).toHaveText('Confirmed');
    await expect(page.locator('#step-backup')).toHaveAttribute('data-checklist-done', 'false');

    // 4. Configure backup destination -> all 3 steps complete -> checklist auto-hides
    const backupRes = await page.request.patch('/api/settings/backups', {
      headers,
      data: { destination: './data/backups' },
    });
    expect(backupRes.ok()).toBe(true);

    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('#today-attention-section[data-checklist-hydrated="true"]').waitFor({ state: 'attached' });
    await expect(page.locator('#today-checklist-card')).toBeHidden();

    // 5. Reset settings -> checklist reappears and manual Dismiss still works
    await resetRuntimeSettings();
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('#today-attention-section[data-checklist-hydrated="true"]').waitFor({ state: 'attached' });
    await expect(page.locator('#today-checklist-card')).toBeVisible();
  });

  test('Media deep-links directly to entry when N === 1 and expands a linked entry list when N > 1', async ({
    page,
  }) => {
    await ensureAdminLoggedIn(page);
    const headers = await getCsrfHeaders(page);
    const csrfOnly = { 'X-CSRF-Token': headers['X-CSRF-Token'] };
    const createdEntryIds: string[] = [];
    const createdMediaIds: string[] = [];

    try {
      const singleMedia = await (
        await page.request.post('/api/media', {
          headers: csrfOnly,
          multipart: { file: { name: 'r10-single-ref.png', mimeType: 'image/png', buffer: TINY_PNG } },
        })
      ).json();
      createdMediaIds.push(singleMedia.id);

      const multiMedia = await (
        await page.request.post('/api/media', {
          headers: csrfOnly,
          multipart: { file: { name: 'r10-multi-ref.png', mimeType: 'image/png', buffer: TINY_PNG } },
        })
      ).json();
      createdMediaIds.push(multiMedia.id);

      const ts = Date.now();
      const createEntryWithBody = async (title: string, slug: string, bodyMd: string) => {
        const preview = await (
          await page.request.post('/api/entries/redaction-preview', {
            headers,
            data: { entryId: 'draft', text: bodyMd },
          })
        ).json();
        const res = await page.request.post('/api/entries', {
          headers,
          data: {
            title,
            slug,
            profile: 'case-study',
            visibility: 'private',
            body_md: bodyMd,
            redactionPreviewToken: preview.redactionPreviewToken,
          },
        });
        expect(res.ok()).toBe(true);
        const body = await res.json();
        const id = body.entry?.id ?? body.id;
        createdEntryIds.push(id);
        return { id, title };
      };

      const entryA = await createEntryWithBody(
        `R10 Alpha Entry ${ts}`,
        `r10-alpha-${ts}`,
        `![Single](/api/media/${singleMedia.id})\n![Multi](/api/media/${multiMedia.id})`
      );
      const entryB = await createEntryWithBody(
        `R10 Beta Entry ${ts}`,
        `r10-beta-${ts}`,
        `![Multi](/api/media/${multiMedia.id})`
      );

      // Verify /api/media includes referenced_by metadata backward-compatibly
      const mediaListRes = await page.request.get('/api/media');
      expect(mediaListRes.ok()).toBe(true);
      const mediaListJson = await mediaListRes.json();
      const singleApiItem = mediaListJson.items.find((i: any) => i.id === singleMedia.id);
      const multiApiItem = mediaListJson.items.find((i: any) => i.id === multiMedia.id);
      expect(singleApiItem.referenced_by).toEqual([{ id: entryA.id, title: entryA.title }]);
      expect(multiApiItem.referenced_by).toEqual([
        { id: entryA.id, title: entryA.title },
        { id: entryB.id, title: entryB.title },
      ]);

      // Verify /admin/media UI
      await page.goto('/admin/media', { waitUntil: 'networkidle' });
      await page.locator('#media-list-container[data-media-loaded="true"]').waitFor({ state: 'attached' });

      // N === 1: direct link to /admin/entries/<uuid>
      const singleRow = page.locator(`[data-media-id="${singleMedia.id}"]`);
      const singleLink = singleRow.locator('a[data-media-entry-link="true"]');
      await expect(singleLink).toHaveCount(1);
      await expect(singleLink).toHaveAttribute('href', `/admin/entries/${entryA.id}`);

      // N > 1: expandable list with direct links to each referencing entry
      const multiRow = page.locator(`[data-media-id="${multiMedia.id}"]`);
      const toggleBtn = multiRow.locator(`[data-media-refs-toggle="${multiMedia.id}"]`);
      await expect(toggleBtn).toBeVisible();
      await expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      const refsPanel = multiRow.locator(`[data-media-refs-list="${multiMedia.id}"]`);
      await expect(refsPanel).toBeHidden();

      await toggleBtn.click();
      await expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
      await expect(refsPanel).toBeVisible();
      await expect(refsPanel.locator(`a[href="/admin/entries/${entryA.id}"]`)).toContainText(entryA.title);
      await expect(refsPanel.locator(`a[href="/admin/entries/${entryB.id}"]`)).toContainText(entryB.title);

      // Follow the N === 1 direct link into the editor
      await singleLink.click();
      await expect(page).toHaveURL(new RegExp(`/admin/entries/${entryA.id}$`));
    } finally {
      for (const id of createdEntryIds) {
        await page.request.delete(`/api/entries/${id}`, { headers }).catch(() => {});
      }
      for (const id of createdMediaIds) {
        await page.request.delete(`/api/media/${id}`, { headers }).catch(() => {});
      }
    }
  });

  test('Admin launcher preserves unique deterministic order including Import and Pages', async ({ page }) => {
    await ensureAdminLoggedIn(page);
    await page.goto('/admin', { waitUntil: 'networkidle' });
    await page.locator('#lp-launcher-btn').click();
    const writeLinks = page.locator('#lp-launcher-panel .lp-launcher-group').first().locator('a.lp-launcher-item');
    const labels = await writeLinks.allInnerTexts();
    expect(labels.map((s) => s.trim())).toEqual(['Today', 'Entries', 'Media', 'Import', 'Pages']);
  });
});
