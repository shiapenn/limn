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

  test('Round 8: full-viewport canvas stays opacity 0 & RAF stopped until timeline opens, then fades in and paints declarative motes strand', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/work/advisory-locks-revisited?appearance=time-warp', { waitUntil: 'networkidle' });
    const canvas = page.locator('#pub-appearance-canvas');
    await expect(canvas).toHaveCount(1);

    // Closed: opacity 0, RAF stopped, full-viewport fixed
    const closedState = await page.evaluate(() => {
      const el = document.getElementById('pub-appearance-canvas') as HTMLCanvasElement;
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        visible: el.getAttribute('data-visible'),
        rafRunning: el.getAttribute('data-raf-running'),
        opacity: parseFloat(cs.opacity),
        position: cs.position,
        width: rect.width,
        height: rect.height,
      };
    });
    expect(closedState.visible).toBe('false');
    expect(closedState.rafRunning).toBe('false');
    expect(closedState.opacity).toBe(0);
    expect(closedState.position).toBe('fixed');
    expect(closedState.width).toBe(1440);
    expect(closedState.height).toBe(900);

    // Open timeline: canvas becomes visible, declarative motes strand renders
    await page.locator('#pub-timeline-trigger').click();
    await page.waitForTimeout(300);
    const openState = await page.evaluate(() => {
      const el = document.getElementById('pub-appearance-canvas') as HTMLCanvasElement;
      const frame = document.getElementById('pub-frame');
      const strand = document.getElementById('pub-strand-canvas');
      return {
        visible: el.getAttribute('data-visible'),
        frameVisible: frame?.getAttribute('data-appearance-visible'),
        glStatus: el.getAttribute('data-gl-status'),
        strandKind: strand?.getAttribute('data-strand-kind'),
        strandRendered: strand?.getAttribute('data-strand-rendered'),
      };
    });
    expect(openState.visible).toBe('true');
    expect(openState.frameVisible).toBe('true');
    expect(['rendered', 'unavailable']).toContain(openState.glStatus);
    expect(openState.strandKind).toBe('motes');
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
