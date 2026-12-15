import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const GOLDENS_PATH = resolve(process.cwd(), 'tests/parity/reference-goldens.json');
const DEVIATIONS_PATH = resolve(process.cwd(), 'docs/design/parity-deviations.json');

interface ElementSnapshot {
  rect: { x: number; y: number; width: number; height: number };
  backgroundColor: string;
  borderLeftWidth: string;
  borderRightWidth: string;
  borderRadius: string;
  fontSize: string;
  transitionDuration: string;
  overflowY: string;
}

const PLATFORM_SELECTORS: Record<string, string> = {
  shell: '.pub-frame',
  railToggle: '#pub-timeline-trigger',
  askToggle: '#pub-ask-trigger',
  rail: '#pub-time-rail',
  railBody: '#pub-time-rail-content',
  content: '.pub-main',
  asofBar: '.pub-time-banner, .as-of-banner',
  siteHead: '.pub-header',
  ask: '#pub-ask-panel',
  askBody: '#pub-ask-panel-content',
  composer: '.pub-composer',
  sendBtn: '#pub-ask-panel-submit',
  composerCaption: '.pub-composer-caption',
};

async function extractPlatformState(page: import('@playwright/test').Page) {
  return page.evaluate((sels) => {
    const out: Record<string, ElementSnapshot | null> = {};
    for (const [key, sel] of Object.entries(sels)) {
      const el = document.querySelector(sel);
      if (!el) {
        out[key] = null;
        continue;
      }
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      out[key] = {
        rect: {
          x: Math.round(r.x),
          y: Math.round(r.y),
          width: Math.round(r.width),
          height: Math.round(r.height),
        },
        backgroundColor: cs.backgroundColor,
        borderLeftWidth: cs.borderLeftWidth,
        borderRightWidth: cs.borderRightWidth,
        borderRadius: cs.borderRadius,
        fontSize: cs.fontSize,
        transitionDuration: cs.transitionDuration,
        overflowY: cs.overflowY,
      };
    }
    return out;
  }, PLATFORM_SELECTORS);
}

async function sampleBoundaryScanline(page: import('@playwright/test').Page, width: number) {
  const xs = [2, 20, 40, 170, 338, 342, Math.floor(width / 2), width - 342, width - 338, width - 40, width - 20, width - 2]
    .filter((x) => x >= 0 && x < width);
  return page.evaluate((coords) => {
    const midY = Math.floor(window.innerHeight / 2);
    return coords.map((x) => {
      const el = document.elementFromPoint(x, midY);
      let cur: Element | null = el;
      let bg = 'rgba(0, 0, 0, 0)';
      while (cur && cur !== document.documentElement) {
        const c = getComputedStyle(cur).backgroundColor;
        if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') {
          bg = c;
          break;
        }
        cur = cur.parentElement;
      }
      if (bg === 'rgba(0, 0, 0, 0)') bg = getComputedStyle(document.body).backgroundColor;
      return { x, bg };
    });
  }, xs);
}

function diffAgainstGolden(
  stateId: string,
  refState: any,
  platElements: Record<string, ElementSnapshot | null>,
  platScanline: Array<{ x: number; bg: string }>,
  registeredKeys: Set<string>
): string[] {
  const diffs: string[] = [];
  const check = (key: string, ok: boolean, detail: string) => {
    if (!ok && !registeredKeys.has(`${stateId}:${key}`)) {
      diffs.push(`${stateId}:${key} (${detail})`);
    }
  };

  // 1. Column dividers & closed width (Owner finding 1)
  const refRail = refState.elements.rail;
  const platRail = platElements.rail;
  if (refRail && platRail) {
    check('rail.width', Math.abs(refRail.rect.width - platRail.rect.width) <= 4, `ref=${refRail.rect.width} plat=${platRail.rect.width}`);
    check('rail.borderRightWidth', refRail.borderRightWidth === platRail.borderRightWidth, `ref=${refRail.borderRightWidth} plat=${platRail.borderRightWidth}`);
  }
  const refAsk = refState.elements.ask;
  const platAsk = platElements.ask;
  if (refAsk && platAsk) {
    check('ask.width', Math.abs(refAsk.rect.width - platAsk.rect.width) <= 4, `ref=${refAsk.rect.width} plat=${platAsk.rect.width}`);
    check('ask.borderLeftWidth', refAsk.borderLeftWidth === platAsk.borderLeftWidth, `ref=${refAsk.borderLeftWidth} plat=${platAsk.borderLeftWidth}`);
  }

  // 2. Toggle organic blob radius & size (Owner finding 2)
  const refToggle = refState.elements.railToggle;
  const platToggle = platElements.railToggle;
  if (refToggle && platToggle) {
    check('toggle.size', Math.abs(refToggle.rect.width - platToggle.rect.width) <= 2, `ref=${refToggle.rect.width} plat=${platToggle.rect.width}`);
    check('toggle.borderRadius', refToggle.borderRadius === platToggle.borderRadius, `ref=${refToggle.borderRadius} plat=${platToggle.borderRadius}`);
  }

  // 3. Shell viewport height & transition (Owner finding 3)
  const refShell = refState.elements.shell;
  const platShell = platElements.shell;
  if (refShell && platShell) {
    check('shell.height', Math.abs(refShell.rect.height - platShell.rect.height) <= 4, `ref=${refShell.rect.height} plat=${platShell.rect.height}`);
    check('shell.transitionDuration', refShell.transitionDuration === platShell.transitionDuration, `ref=${refShell.transitionDuration} plat=${platShell.transitionDuration}`);
  }

  // 4. Column boundary mid-height scanline (Section 5.4)
  let scanlineMismatches = 0;
  for (let i = 0; i < Math.min(refState.boundaryScanline.length, platScanline.length); i++) {
    if (refState.boundaryScanline[i].bg !== platScanline[i].bg) scanlineMismatches++;
  }
  check('boundary.scanline', scanlineMismatches === 0, `mismatches=${scanlineMismatches}/${platScanline.length}`);

  return diffs;
}

test.describe('WP-19.4a Parity Harness & Canaries (K186)', () => {
  test('K186: Parity harness runs against committed reference-goldens.json and proves canaries fail on pre-skin main', async ({ page }) => {
    if (!process.env.REFERENCE_DIR) {
      console.warn('[parity] REFERENCE_DIR is unset — skipping live reference recording; comparing platform against committed tests/parity/reference-goldens.json.');
    }
    const goldens = JSON.parse(readFileSync(GOLDENS_PATH, 'utf8'));
    const deviationsFile = JSON.parse(readFileSync(DEVIATIONS_PATH, 'utf8'));
    const registered = new Set<string>((deviationsFile.deviations || []).map((d: any) => d.key));

    const summary: Record<string, number> = {};

    // Check closed-1440-light
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/work/advisory-locks-revisited', { waitUntil: 'load' });
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    const closedDiffs = diffAgainstGolden(
      'closed-1440-light',
      goldens.states['closed-1440-light'],
      await extractPlatformState(page),
      await sampleBoundaryScanline(page, 1440),
      registered
    );
    summary['closed-1440-light'] = closedDiffs.length;

    // Check rail-open-1440-light
    await page.click('#pub-timeline-trigger');
    await page.waitForTimeout(250);
    const railDiffs = diffAgainstGolden(
      'rail-open-1440-light',
      goldens.states['rail-open-1440-light'],
      await extractPlatformState(page),
      await sampleBoundaryScanline(page, 1440),
      registered
    );
    summary['rail-open-1440-light'] = railDiffs.length;

    // Check ask-open-1440-light
    await page.click('#pub-ask-trigger');
    await page.waitForTimeout(250);
    const askDiffs = diffAgainstGolden(
      'ask-open-1440-light',
      goldens.states['ask-open-1440-light'],
      await extractPlatformState(page),
      await sampleBoundaryScanline(page, 1440),
      registered
    );
    summary['ask-open-1440-light'] = askDiffs.length;

    console.log('[WP-19.4a Parity Canary Diffs on pre-skin main]', JSON.stringify(summary));

    // Canary proof: on pre-skin main (WP-19.4a), EVERY state MUST detect > 0 unregistered diffs
    expect(summary['closed-1440-light']).toBeGreaterThan(0);
    expect(summary['rail-open-1440-light']).toBeGreaterThan(0);
    expect(summary['ask-open-1440-light']).toBeGreaterThan(0);
  });
});
