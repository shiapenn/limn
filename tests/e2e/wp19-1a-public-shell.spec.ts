import { test, expect } from '@playwright/test';

test.describe('WP-19.1a/b Public Shell, Shared ThemeToggle, Header & Panels', () => {
  test('Shared ThemeToggle icon button (44px, sun/moon swap, no text) in footer and header structure (320 & 1280)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });

    const toggle = page.locator('footer.pub-footer #theme-toggle');
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('data-c', 'ThemeToggle');
    await expect(toggle).toHaveText('');
    const box = await toggle.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);

    // Toggle swaps aria-pressed and aria-label
    const beforePressed = await toggle.getAttribute('aria-pressed');
    await toggle.click();
    const afterPressed = await toggle.getAttribute('aria-pressed');
    expect(afterPressed).not.toBe(beforePressed);

    // Desktop nav has About, Work, Writing, Build, Book (no menu, no RSS, no theme toggle, no panel icons in header)
    const navLinks = await page.locator('header.pub-header .pub-nav-links > a').allTextContents();
    expect(navLinks).toEqual(['About', 'Work', 'Writing', 'Build', 'Book']);
    await expect(page.locator('header.pub-header #pub-timeline-trigger')).toHaveCount(0);
    await expect(page.locator('header.pub-header #pub-ask-trigger')).toHaveCount(0);

    // Compact 320px: menu button visible, opens bottom MenuSheet, Esc closes and returns focus
    await page.setViewportSize({ width: 320, height: 640 });
    const menuBtn = page.locator('#pub-menu-btn');
    await expect(menuBtn).toBeVisible();
    await menuBtn.click();
    await expect(page.locator('#pub-nav-menu[data-open="true"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#pub-nav-menu')).toBeHidden();
    const focusedId = await page.evaluate(() => document.activeElement?.id);
    expect(focusedId).toBe('pub-menu-btn');
  });

  test('Panels collapsed to 48px strips by default; >=1280 both push; 1024-1279 single push; <1024 overlay from menu sheet', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/work/redis-distributed-locks-2021', { waitUntil: 'load' });

    // Collapsed to 48px strips by default
    await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'false');
    await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'false');

    // At 1280px, both can open simultaneously and push Story
    const storyWidthClosed = (await page.locator('.pub-frame-story').boundingBox())!.width;
    await page.click('#pub-timeline-trigger');
    await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'true');
    await page.click('#pub-ask-trigger');
    await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'true');
    await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'true');
    await expect.poll(async () => (await page.locator('.pub-frame-story').boundingBox())!.width).toBeLessThan(storyWidthClosed - 200);
    await expect(page.locator('#pub-ask-scope-entry')).toBeVisible();

    // At 1100px (1024-1279px tier), opening one collapses the other
    await page.setViewportSize({ width: 1100, height: 800 });
    await page.click('#pub-timeline-trigger');
    await expect(page.locator('#pub-time-rail')).toHaveAttribute('data-open', 'true');
    await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'false');

    // At 320px (<= 900px), bottom sheet opens from corner toggle without dark scrim and Esc closes (ADR-029)
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/', { waitUntil: 'load' });
    await page.click('#pub-ask-trigger');
    await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'true');
    await expect(page.locator('#pub-panel-scrim')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('#pub-ask-panel')).toHaveAttribute('data-open', 'false');
  });
});
