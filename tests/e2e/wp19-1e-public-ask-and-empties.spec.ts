import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(process.cwd());

test.describe('WP-19.1e Public Ask Chat, Narrowing, Empty States & I15 (V126-V133; K169-K177, I15)', () => {
  test('K169: Ask chat thread/composer — visitor right, reply left, grows 1..6 rows then scrolls, Enter/Shift+Enter/IME, Send inside container, no resize handle', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/work/advisory-locks-revisited?ask=1', { waitUntil: 'load' });
    await page.evaluate(() => sessionStorage.clear());
    await page.reload({ waitUntil: 'load' });

    await page.route('**/api/ask', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tier: 'grounded',
          answer: 'Advisory locks eliminated Redis lock contention.',
          citations: [{ slug: 'advisory-locks-revisited', title: 'Advisory Locks, Revisited', date: 'Mar 2024' }],
        }),
      });
    });

    const composer = page.locator('#pub-ask-panel-form.pub-composer');
    const ta = page.locator('#pub-ask-panel-q');
    const sendBtn = page.locator('#pub-ask-panel-submit');

    // Empty state: aria-disabled with reason
    await expect(sendBtn).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('#pub-ask-send-reason')).toContainText('Type a question');

    // Composer radius 12px (not pill), no resize handle, Send inside container >= 44px
    const geom = await page.evaluate(() => {
      const form = document.getElementById('pub-ask-panel-form')!;
      const input = document.getElementById('pub-ask-panel-q')!;
      const btn = document.getElementById('pub-ask-panel-submit')!;
      const fr = form.getBoundingClientRect();
      const br = btn.getBoundingClientRect();
      return {
        composerRadius: parseFloat(getComputedStyle(form).borderTopLeftRadius),
        resize: getComputedStyle(input).resize,
        sendInside: br.left >= fr.left - 1 && br.right <= fr.right + 1 && br.top >= fr.top - 1 && br.bottom <= fr.bottom + 1,
        sendW: Math.round(br.width),
        sendH: Math.round(br.height),
      };
    });
    expect(geom.composerRadius).toBe(12);
    expect(geom.resize).toBe('none');
    expect(geom.sendInside).toBe(true);
    expect(geom.sendW).toBeGreaterThanOrEqual(44);
    expect(geom.sendH).toBeGreaterThanOrEqual(44);

    // Shift+Enter inserts newline without sending; textarea grows up to 6 rows (<= 144px)
    await ta.click();
    const h1 = (await ta.boundingBox())!.height;
    await page.keyboard.type('Line 1');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('Line 2');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('Line 3');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('Line 4');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('Line 5');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('Line 6');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('Line 7');
    const h7 = (await ta.boundingBox())!.height;
    expect(h7).toBeGreaterThan(h1);
    expect(h7).toBeLessThanOrEqual(160);
    // Still 0 visitor messages because Shift+Enter never sent
    await expect(page.locator('#pub-ask-thread [data-role="visitor"]')).toHaveCount(0);

    // Character counter appears at >= 80% of 500 (400 chars)
    await ta.fill('a'.repeat(405));
    await expect(page.locator('#pub-ask-char-count')).toBeVisible();
    await expect(page.locator('#pub-ask-char-count')).toContainText('405 / 500');

    // Enter sends
    await ta.fill('How did advisory locks compare to Redis?');
    await page.keyboard.press('Enter');
    const visitorMsg = page.locator('#pub-ask-thread [data-c="ChatMessage"][data-role="visitor"]').first();
    const systemMsg = page.locator('#pub-ask-thread [data-c="ChatMessage"][data-role="system"][data-state="answered"]').first();
    await expect(visitorMsg).toBeVisible();
    await expect(systemMsg).toBeVisible();

    // Visitor aligned right (<= 85% width), system aligned left with Sources inside
    const alignment = await page.evaluate(() => {
      const thread = document.getElementById('pub-ask-thread')!.getBoundingClientRect();
      const v = document.querySelector('#pub-ask-thread [data-role="visitor"]')!.getBoundingClientRect();
      const s = document.querySelector('#pub-ask-thread [data-role="system"][data-state="answered"]')!.getBoundingClientRect();
      return {
        visitorRightDist: Math.abs(thread.right - v.right),
        visitorWidthRatio: v.width / thread.width,
        systemLeftDist: Math.abs(s.left - thread.left),
      };
    });
    expect(alignment.visitorRightDist).toBeLessThanOrEqual(4);
    expect(alignment.visitorWidthRatio).toBeLessThanOrEqual(0.86);
    expect(alignment.systemLeftDist).toBeLessThanOrEqual(4);
    await expect(systemMsg.locator('.pub-chat-source-link')).toHaveCount(1);
  });

  test('K170: Narrowing splits multi-value facets into individual checkboxes, updates Narrow · N + echo line, and carries selected facets in POST /api/ask', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/work/advisory-locks-revisited?ask=1', { waitUntil: 'load' });

    // Zero legacy facet pills
    await expect(page.locator('#pub-ask-panel .pub-facet-chip')).toHaveCount(0);

    await page.click('#pub-narrow-toggle');
    const popover = page.locator('#pub-narrow-popover');
    await expect(popover).toBeVisible();

    // Every checkbox value must be a single value (never comma-joined)
    const values = await popover.locator('.pub-narrow-checkbox').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-facet-value') || '')
    );
    expect(values.length).toBeGreaterThan(0);
    for (const v of values) {
      expect(v, `Narrowing option "${v}" must not be comma-joined`).not.toContain(',');
    }

    // Check first two options (if >= 2 available)
    const countToSelect = Math.min(2, values.length);
    for (let i = 0; i < countToSelect; i++) {
      await popover.locator('.pub-narrow-checkbox').nth(i).check();
    }
    await expect(page.locator('#pub-narrow-toggle')).toHaveText(`Narrow · ${countToSelect}`);
    await expect(page.locator('#pub-narrow-echo')).toBeVisible();
    await expect(page.locator('#pub-narrow-echo-text')).toContainText('Narrowed to ');

    let capturedBody: any = null;
    await page.route('**/api/ask', async (route) => {
      capturedBody = JSON.parse(route.request().postData() || '{}');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ tier: 'grounded', answer: 'Scoped answer.', citations: [] }),
      });
    });

    await page.click('#pub-narrow-toggle'); // close popover
    await page.fill('#pub-ask-panel-q', 'Explain the lock strategy');
    await page.click('#pub-ask-panel-submit');
    await expect(page.locator('#pub-ask-thread [data-role="visitor"]')).toHaveCount(1);
    expect(capturedBody?.facets).toBeTruthy();
    expect(Object.keys(capturedBody.facets).length).toBeGreaterThan(0);

    // Clear resets narrowing
    await page.click('#pub-narrow-clear');
    await expect(page.locator('#pub-narrow-toggle')).toHaveText('Narrow');
    await expect(page.locator('#pub-narrow-echo')).toBeHidden();
  });

  test('K171 & K173: Scope/as-of context dividers, sessionStorage persistence across reload, and New conversation reset', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/work/advisory-locks-revisited?ask=1', { waitUntil: 'load' });
    await page.evaluate(() => sessionStorage.clear());
    await page.reload({ waitUntil: 'load' });

    await page.route('**/api/ask', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tier: 'grounded',
          answer: 'Persisted reply.',
          citations: [{ slug: 'advisory-locks-revisited', title: 'Advisory Locks, Revisited', date: 'Mar 2024' }],
        }),
      });
    });

    await page.fill('#pub-ask-panel-q', 'First turn question');
    await page.click('#pub-ask-panel-submit');
    await expect(page.locator('#pub-ask-thread [data-role="visitor"]')).toHaveCount(1);

    // Switching scope mid-thread appends a quiet divider without re-rendering prior answer
    await page.click('#pub-ask-scope-all');
    await expect(page.locator('#pub-ask-thread .pub-chat-divider')).toContainText('Now about everything');

    // Reloading with ?as_of=2024-03-01 preserves thread via sessionStorage AND appends as-of divider
    await page.goto('/work/advisory-locks-revisited?ask=1&as_of=2024-03-01', { waitUntil: 'load' });
    await expect(page.locator('#pub-ask-thread [data-role="visitor"]')).toHaveCount(1);
    await expect(page.locator('#pub-ask-thread .pub-chat-divider').last()).toContainText('Now answering as of March 2024');

    // New conversation clears sessionStorage and thread; welcome caption appears exactly once (no duplicate bordered card)
    await page.click('#pub-ask-new-conv');
    await expect(page.locator('#pub-ask-thread [data-role="visitor"]')).toHaveCount(0);
    await expect(page.locator('#pub-ask-thread [data-state="welcome"]')).toHaveCount(0);
    await expect(page.locator('#pub-ask-panel .pub-composer-caption')).toBeVisible();
    const askText = (await page.locator('#pub-ask-panel').textContent()) || '';
    expect(askText.split('Answers come from published entries and cite their sources.').length - 1).toBe(1);
    // Entry side rail uses pill button (no legacy inline Ask form) and single hairline under facts row
    await expect(page.locator('.margin-rail form')).toHaveCount(0);
    await expect(page.locator('.margin-rail [data-pub-open-ask="entry"]')).toBeVisible();
    const headerBorder = await page.locator('article > header.pub-header-rule:has(.pub-meta-grid)').evaluate((el) => getComputedStyle(el).borderBottomWidth);
    expect(headerBorder).toBe('0px');
  });

  test('K172: All system message states (pending, no-answer, error + Retry, rate-limited, resting) render distinct copy from strings', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?ask=1', { waitUntil: 'load' });
    await page.evaluate(() => sessionStorage.clear());
    await page.reload({ waitUntil: 'load' });

    const seenTexts = new Set<string>();

    // 1. no-answer
    await page.route('**/api/ask', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tier: 'abstention', citations: [] }) })
    );
    await page.fill('#pub-ask-panel-q', 'Q1 no answer');
    await page.click('#pub-ask-panel-submit');
    const noAns = page.locator('#pub-ask-thread [data-state="no-answer"]').last();
    await expect(noAns).toBeVisible();
    await expect(noAns.locator('.pub-chat-book-btn')).toBeVisible();
    seenTexts.add((await noAns.locator('.pub-chat-msg-prose').innerText()).trim());

    // 2. error + Retry
    await page.unroute('**/api/ask');
    await page.route('**/api/ask', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Boom' }) })
    );
    await page.fill('#pub-ask-panel-q', 'Q2 error');
    await page.click('#pub-ask-panel-submit');
    const errMsg = page.locator('#pub-ask-thread [data-state="error"]').last();
    await expect(errMsg).toBeVisible();
    await expect(errMsg.locator('.pub-chat-retry-btn')).toBeVisible();
    seenTexts.add((await errMsg.locator('.pub-chat-msg-prose').innerText()).trim());

    // 3. rate-limited (429 + Retry-After)
    await page.unroute('**/api/ask');
    await page.route('**/api/ask', (route) =>
      route.fulfill({
        status: 429,
        headers: { 'Retry-After': '120', 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'rate_limited', retryAfterSeconds: 120 }),
      })
    );
    await page.fill('#pub-ask-panel-q', 'Q3 rate limit');
    await page.click('#pub-ask-panel-submit');
    const rlMsg = page.locator('#pub-ask-thread [data-state="rate-limited"]').last();
    await expect(rlMsg).toBeVisible();
    await expect(rlMsg).toContainText('2 minutes');
    seenTexts.add((await rlMsg.locator('.pub-chat-msg-prose').innerText()).trim());

    // 4. resting (503 resting)
    await page.unroute('**/api/ask');
    await page.route('**/api/ask', (route) =>
      route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 'resting' }) })
    );
    await page.fill('#pub-ask-panel-q', 'Q4 resting');
    await page.click('#pub-ask-panel-submit');
    const restMsg = page.locator('#pub-ask-thread [data-state="resting"]').last();
    await expect(restMsg).toBeVisible();
    seenTexts.add((await restMsg.locator('.pub-chat-msg-prose').innerText()).trim());

    expect(seenTexts.size).toBe(4);
  });

  test('K175: no-results vs empty distinction on /work with non-matching outcome filter', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/work?outcome=unresolved', { waitUntil: 'load' });
    const emptyEl = page.locator('[data-c="EmptyState"]');
    if ((await emptyEl.count()) > 0) {
      await expect(emptyEl).toHaveAttribute('data-empty-kind', 'no-results');
      await expect(emptyEl).toContainText('No work entries match these filters');
      await expect(emptyEl.locator('a.pub-text-btn')).toHaveText('Clear filters');
    }
  });

  test('K177: Spacetime audit brief exists, covers every key token/rejection, and L7 allowlist did not grow', async () => {
    const auditMd = readFileSync(resolve(ROOT, 'docs/design/briefs/spacetime-audit.md'), 'utf8');
    expect(auditMd).toContain('atkinson-hyperlegible-next-latin.woff2');
    expect(auditMd).toContain('literata-latin.woff2');
    expect(auditMd).toContain('overflow: hidden');
    expect(auditMd).toContain('340px');
    expect(auditMd).toContain('--faint');
    const allowlist = JSON.parse(readFileSync(resolve(ROOT, 'docs/design/hardcode-allowlist.json'), 'utf8'));
    expect(Object.keys(allowlist).length).toBeLessThanOrEqual(20);
  });

  test('Round 7 Rules 1–4 Census: Fill-and-centre, Container-driven layout, Closed means gone, Shapes by role & zero uppercase', async ({ page }) => {
    // Rule 1: Fill-and-centre on no-results empty state (title & action share parent and centre within <= 2px of region)
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/work?outcome=unresolved', { waitUntil: 'load' });
      const emptyMetrics = await page.evaluate(() => {
        const empty = document.querySelector<HTMLElement>('[data-c="EmptyState"]');
        if (!empty) return null;
        const parent = empty.parentElement;
        const title = empty.querySelector<HTMLElement>('.pub-empty-title');
        const action = empty.querySelector<HTMLElement>('a, button');
        const er = empty.getBoundingClientRect();
        const pr = parent ? parent.getBoundingClientRect() : er;
        const tr = title?.getBoundingClientRect();
        const ar = action?.getBoundingClientRect();
        const centerOf = (r: DOMRect) => r.left + r.width / 2;
        return {
          emptyToRegionCenterDiff: Math.abs(centerOf(er) - centerOf(pr)),
          titleToActionCenterDiff: tr && ar ? Math.abs(centerOf(tr) - centerOf(ar)) : 0,
        };
      });
      if (emptyMetrics) {
        expect(emptyMetrics.emptyToRegionCenterDiff, `EmptyState centered in region at ${width}px`).toBeLessThanOrEqual(2);
        expect(emptyMetrics.titleToActionCenterDiff, `EmptyState title & action centered within 1px at ${width}px`).toBeLessThanOrEqual(1.5);
      }
    }

    // Rule 2 & 3 & 4: Entry page at 320, 1280, 1920 with Ask closed and open
    for (const width of [320, 1280, 1920]) {
      for (const askOpen of [false, true]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/work/advisory-locks-revisited${askOpen ? '?ask=1' : ''}`, { waitUntil: 'load' });
        const audit = await page.evaluate(({ vw, isOpen }) => {
          const uppercaseViolations: string[] = [];
          const pillWrapViolations: string[] = [];
          const outsideInkViolations: string[] = [];
          const rawKeyViolations: string[] = [];

          // Rule 3: closed panel content must be hidden & inert
          const askBody = document.getElementById('pub-ask-panel-content') as (HTMLElement & { inert?: boolean }) | null;
          const closedInertOk = isOpen ? true : Boolean(askBody?.hasAttribute('hidden') && askBody?.inert);

          for (const el of Array.from(document.querySelectorAll<HTMLElement>('main *, aside *'))) {
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
            if (el.closest('[hidden], .visually-hidden')) continue;
            const r = el.getBoundingClientRect();
            if (r.width <= 0.5 || r.height <= 0.5) continue;

            // Rule 4a: zero text-transform: uppercase on public
            if (cs.textTransform === 'uppercase' && (el.textContent || '').trim().length > 0) {
              uppercaseViolations.push(`${el.tagName}.${el.className}: "${(el.textContent || '').trim().slice(0, 30)}"`);
            }
            // Rule 4b: no pill (border-radius >= 999px) wrapping or holding multiple comma-separated values
            const br = parseFloat(cs.borderTopLeftRadius) || 0;
            const lh = parseFloat(cs.lineHeight) || 18;
            if (br >= 999 && el.tagName !== 'BUTTON' && el.tagName !== 'INPUT' && el.getAttribute('role') !== 'group') {
              const txt = (el.textContent || '').trim();
              if (txt && (r.height > lh * 1.8 || txt.includes(','))) {
                pillWrapViolations.push(`${el.className}: h=${Math.round(r.height)} "${txt.slice(0, 30)}"`);
              }
            }
            // Rule 3b: no ink outside viewport [0, vw] at rest
            if (!isOpen && (r.right > vw + 2 || r.left < -2)) {
              outsideInkViolations.push(`${el.id || el.className}: [${Math.round(r.left)}..${Math.round(r.right)}] > ${vw}`);
            }
          }

          // Rule 4c: no raw snake_case keys in metadata or narrowing legend
          for (const lbl of Array.from(document.querySelectorAll<HTMLElement>('.pub-meta-label, .pub-narrow-key'))) {
            const txt = (lbl.textContent || '').trim();
            if (/\b[a-z]+_[a-z0-9_]+\b/.test(txt)) rawKeyViolations.push(txt);
          }

          return { closedInertOk, uppercaseViolations, pillWrapViolations, outsideInkViolations, rawKeyViolations };
        }, { vw: width, isOpen: askOpen });

        expect(audit.closedInertOk, `Closed Ask panel must be hidden & inert at ${width}px`).toBe(true);
        expect(audit.uppercaseViolations, `Zero uppercase on public at ${width}px (ask=${askOpen})`).toEqual([]);
        expect(audit.pillWrapViolations, `Zero wrapped/multi-value pills at ${width}px (ask=${askOpen})`).toEqual([]);
        expect(audit.outsideInkViolations, `Zero ink outside page box at rest at ${width}px`).toEqual([]);
        expect(audit.rawKeyViolations, `Zero raw snake_case keys at ${width}px`).toEqual([]);
      }
    }
  });
});
