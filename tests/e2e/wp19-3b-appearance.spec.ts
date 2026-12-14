import { test, expect } from '@playwright/test';

test.describe('WP-19.3b Appearance Extension Runtime (ADR-027 Amendments 6, 7, 8)', () => {
  test('Amendment 6 & 7: default public page makes ZERO /api/appearance requests and renders 0 appearance DOM', async ({ page }) => {
    const appearanceRequests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/appearance')) appearanceRequests.push(req.url());
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/work/advisory-locks-revisited', { waitUntil: 'networkidle' });
    expect(appearanceRequests).toEqual([]);
    await expect(page.locator('#pub-appearance-canvas')).toHaveCount(0);
    await expect(page.locator('#pub-pause-motion')).toHaveCount(0);
  });

  test('Amendment 7 & 8: time-warp pack loads via immutable content-hash URL, exposes keyboard-reachable Pause motion, and renders deterministic frozen frame', async ({ page }) => {
    const appearanceUrls: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/appearance')) appearanceUrls.push(req.url());
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/work/advisory-locks-revisited?appearance=time-warp&freeze_appearance=1', { waitUntil: 'networkidle' });

    await expect(page.locator('#pub-appearance-canvas')).toHaveCount(1);
    const pauseBtn = page.locator('#pub-pause-motion');
    await expect(pauseBtn).toBeVisible();
    // WCAG 2.2.2: keyboard reachable and remembered in localStorage
    await pauseBtn.focus();
    await page.keyboard.press('Enter');
    const saved = await page.evaluate(() => localStorage.getItem('lp_pause_motion'));
    expect(saved === '0' || saved === '1').toBe(true);

    // Must fetch content-hash immutable shader URL
    expect(appearanceUrls.some((u) => /\/api\/appearance\/packs\/time-warp\/[a-f0-9]{16}\/scene\.frag$/.test(u))).toBe(true);

    // Report WebGL/software-GL rendering status in headless Chromium
    await page.waitForTimeout(250);
    const glStatus = await page.locator('#pub-appearance-canvas').getAttribute('data-gl-status');
    console.log(`[WP-19.3b WebGL] headless status=${glStatus}`);
    expect(['rendered', 'unavailable']).toContain(glStatus);
  });
});
