import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const GOLDENS_PATH = resolve(process.cwd(), 'tests/parity/reference-goldens.json');
const MAP_PATH = resolve(process.cwd(), 'tests/parity/element-map.json');
const DEVIATIONS_PATH = resolve(process.cwd(), 'docs/design/parity-deviations.json');

interface PseudoSnap {
  exists: boolean;
  content?: string;
  width?: string;
  height?: string;
  top?: string;
  right?: string;
  left?: string;
  borderRadius?: string;
  backgroundColor?: string;
}

interface ElementSnapshot {
  rect: { x: number; y: number; relX: number; relY: number; width: number; height: number };
  visible: boolean;
  display: string;
  visibility: string;
  backgroundColor: string;
  borderLeftWidth: string;
  borderRightWidth: string;
  borderTopWidth: string;
  borderBottomWidth: string;
  borderRadius: string;
  fontSize: string;
  fontWeight: string;
  color: string;
  opacity: string;
  filter: string;
  transform: string;
  transitionDuration: string;
  textDecorationLine: string;
  overflowY: string;
  pseudos?: { before: PseudoSnap; after: PseudoSnap; count: number };
}

const elementMap = JSON.parse(readFileSync(MAP_PATH, 'utf8'));

function normColor(c: string): string {
  const srgb = (c || '').match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (srgb) {
    return `rgb(${Math.round(parseFloat(srgb[1]) * 255)}, ${Math.round(parseFloat(srgb[2]) * 255)}, ${Math.round(parseFloat(srgb[3]) * 255)})`;
  }
  return (c || '').trim();
}

async function extractPlatformState(page: import('@playwright/test').Page) {
  return page.evaluate((m: any) => {
    const colEls: Record<string, Element | null> = {
      root: document.querySelector(m.elements.shell.platform),
      rail: document.querySelector(m.elements.rail.platform),
      content: document.querySelector(m.elements.content.platform),
      ask: document.querySelector(m.elements.ask.platform),
    };
    const colRects: Record<string, { x: number; y: number; width: number; height: number }> = {};
    for (const [k, el] of Object.entries(colEls)) {
      const r = el ? el.getBoundingClientRect() : { x: 0, y: 0, width: 0, height: 0 };
      colRects[k] = { x: r.x, y: r.y, width: r.width, height: r.height };
    }

    const readPseudo = (el: Element, pseudo: string) => {
      const ps = getComputedStyle(el, pseudo);
      const exists = Boolean(ps.content && ps.content !== 'none' && ps.content !== 'normal');
      if (!exists) return { exists: false };
      return {
        exists: true,
        content: ps.content,
        width: ps.width,
        height: ps.height,
        top: ps.top,
        right: ps.right,
        left: ps.left,
        borderRadius: ps.borderRadius,
        backgroundColor: ps.backgroundColor,
      };
    };

    const elements: Record<string, ElementSnapshot | null> = {};
    for (const [key, cfg] of Object.entries<any>(m.elements)) {
      const el = document.querySelector(cfg.platform);
      if (!el) {
        elements[key] = null;
        continue;
      }
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const col = colRects[cfg.column] || colRects.root;
      const before = cfg.checkPseudos ? readPseudo(el, '::before') : undefined;
      const after = cfg.checkPseudos ? readPseudo(el, '::after') : undefined;
      elements[key] = {
        rect: {
          x: Math.round(r.x),
          y: Math.round(r.y),
          relX: Math.round(r.x - col.x),
          relY: Math.round(r.y - col.y),
          width: Math.round(r.width),
          height: Math.round(r.height),
        },
        visible: cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0 && r.width > 0 && r.height > 0,
        display: cs.display,
        visibility: cs.visibility,
        backgroundColor: cs.backgroundColor,
        borderLeftWidth: cs.borderLeftWidth,
        borderRightWidth: cs.borderRightWidth,
        borderTopWidth: cs.borderTopWidth,
        borderBottomWidth: cs.borderBottomWidth,
        borderRadius: cs.borderRadius,
        fontSize: cs.fontSize,
        fontWeight: cs.fontWeight,
        color: cs.color,
        opacity: cs.opacity,
        filter: cs.filter,
        transform: cs.transform,
        transitionDuration: cs.transitionDuration,
        textDecorationLine: cs.textDecorationLine,
        overflowY: cs.overflowY,
        ...(cfg.checkPseudos && before && after
          ? { pseudos: { before, after, count: (before.exists ? 1 : 0) + (after.exists ? 1 : 0) } }
          : {}),
      };
    }

    // Forbidden extras check
    const extras: string[] = [];
    for (const f of m.forbiddenExtras || []) {
      const el = document.querySelector(f.selector);
      if (el) {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0 && r.width > 0 && r.height > 0) {
          extras.push(f.id);
        }
      }
    }

    // Forbidden strings check across chrome (header, rail, asof, ask)
    const chromeText = [
      document.querySelector('.pub-header')?.textContent || '',
      document.querySelector('#pub-time-rail')?.textContent || '',
      document.querySelector('#pub-asof-bar')?.textContent || '',
      document.querySelector('#pub-ask-panel')?.textContent || '',
    ].join(' ');
    const forbiddenStringsFound = (m.referenceStrings?.forbiddenStrings || []).filter((s: string) =>
      chromeText.includes(s)
    );

    // Specific structural checks for Section 3 defects
    const asofBar = document.querySelector('#pub-asof-bar');
    const storyCol = document.querySelector('.pub-frame-story');
    const asofInsideStory = Boolean(asofBar && storyCol && storyCol.contains(asofBar));
    const sendSvgPath = document.querySelector('#pub-ask-panel-submit svg path')?.getAttribute('d') || '';
    const sendHasUpArrow = /M12\s+19V6/i.test(sendSvgPath) || /polyline/i.test(document.querySelector('#pub-ask-panel-submit svg')?.innerHTML || '');
    const suggestCount = document.querySelectorAll('#pub-ask-panel .pub-suggest button, #pub-ask-panel .pub-suggest-list button').length;
    const chipCount = document.querySelectorAll('#pub-narrow-chips button').length;
    const hasChipContainer = Boolean(document.querySelector('#pub-narrow-chips[data-c="ValueChips"]'));
    const firstEntryLink = document.querySelector('.entry-list a, .entries a') as HTMLElement | null;
    const entryLinkStyle = firstEntryLink
      ? {
          fontSize: parseFloat(getComputedStyle(firstEntryLink).fontSize),
          fontWeight: parseInt(getComputedStyle(firstEntryLink).fontWeight, 10),
          textDecorationLine: getComputedStyle(firstEntryLink).textDecorationLine,
        }
      : null;

    return {
      elements,
      extras,
      forbiddenStringsFound,
      asofInsideStory,
      sendHasUpArrow,
      suggestCount,
      chipCount,
      hasChipContainer,
      entryLinkStyle,
    };
  }, elementMap);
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

export function diffStateAgainstGolden(
  stateId: string,
  refState: any,
  plat: Awaited<ReturnType<typeof extractPlatformState>>,
  platScanline: Array<{ x: number; bg: string }>,
  registeredDeviations: Set<string>
): string[] {
  const diffs: string[] = [];
  const check = (key: string, cond: boolean, detail: string) => {
    const fullKey = `${stateId}:${key}`;
    if (!cond && !registeredDeviations.has(fullKey) && !registeredDeviations.has(key)) {
      diffs.push(`${fullKey} (${detail})`);
    }
  };

  const pe = plat.elements;
  const re = refState.elements;

  // 1. Forbidden extras & forbidden strings (Defects 5, 6, 7, 8, 9)
  for (const extraId of plat.extras) {
    check(extraId, false, 'forbidden legacy element visible');
  }
  for (const str of plat.forbiddenStringsFound) {
    check(`string.forbidden.${str}`, false, `found "${str}" in chrome`);
  }

  // 2. Side columns zero border & exact width (Defects 5, 7)
  for (const key of ['rail', 'ask']) {
    const r = re[key];
    const p = pe[key];
    if (r && p) {
      check(`${key}.borderLeft`, p.borderLeftWidth === r.borderLeftWidth, `ref=${r.borderLeftWidth} plat=${p.borderLeftWidth}`);
      check(`${key}.borderRight`, p.borderRightWidth === r.borderRightWidth, `ref=${r.borderRightWidth} plat=${p.borderRightWidth}`);
      check(`${key}.width`, Math.abs(p.rect.width - r.rect.width) <= 2, `ref=${r.rect.width} plat=${p.rect.width}`);
      if (stateId.includes('bottom-sheet')) {
        check(`${key}.borderRadius`, p.borderRadius === r.borderRadius, `ref=${r.borderRadius} plat=${p.borderRadius}`);
      }
    }
  }

  // 3. Header fills content column + theme toggle present (Defects 1, 2)
  if (re.siteHead && pe.siteHead && re.content && pe.content) {
    check('siteHead.fullWidth', Math.abs(pe.siteHead.rect.width - pe.content.rect.width) <= 2, `head=${pe.siteHead.rect.width} col=${pe.content.rect.width}`);
    if (re.owner && pe.owner) {
      check('owner.relX', Math.abs(pe.owner.rect.relX - re.owner.rect.relX) <= 6, `ref=${re.owner.rect.relX} plat=${pe.owner.rect.relX}`);
    }
    if (re.headerThemeBtn && re.headerThemeBtn.visible) {
      check('headerThemeBtn.visible', Boolean(pe.headerThemeBtn?.visible), `ref=visible plat=${pe.headerThemeBtn ? pe.headerThemeBtn.display : 'missing'}`);
    }
  }

  // 4. Past banner inside center column & mobile non-overlap (Defects 3, 4)
  if (stateId.includes('past')) {
    check('asofBar.insideStory', plat.asofInsideStory, 'asofBar must be inside center story column');
    if (re.asofBar && pe.asofBar && re.content && pe.content) {
      check('asofBar.widthMatchesStory', Math.abs(pe.asofBar.rect.width - pe.content.rect.width) <= 2, `bar=${pe.asofBar.rect.width} col=${pe.content.rect.width}`);
    }
    if (stateId.includes('320') && pe.asofOrb && pe.asofText && pe.returnNow) {
      check('asofOrb.hiddenMobile', !pe.asofOrb.visible, `orb visible=${pe.asofOrb.visible}`);
      check('asofText.noOverlapBtn', pe.asofText.rect.x + pe.asofText.rect.width <= pe.returnNow.rect.x + 2, `textRight=${pe.asofText.rect.x + pe.asofText.rect.width} btnLeft=${pe.returnNow.rect.x}`);
    }
  }

  // 5. Toggle organic shape & pseudo-element count (Defect 6)
  if (re.railToggle && pe.railToggle) {
    check('railToggle.size', Math.abs(pe.railToggle.rect.width - re.railToggle.rect.width) <= 2, `ref=${re.railToggle.rect.width} plat=${pe.railToggle.rect.width}`);
    check('railToggle.borderRadius', pe.railToggle.borderRadius === re.railToggle.borderRadius, `ref=${re.railToggle.borderRadius} plat=${pe.railToggle.borderRadius}`);
    if (re.railToggle.pseudos && pe.railToggle.pseudos) {
      check('railToggle.pseudoCount', pe.railToggle.pseudos.count === re.railToggle.pseudos.count, `ref=${re.railToggle.pseudos.count} plat=${pe.railToggle.pseudos.count}`);
    }
  }

  // 6. Ask panel: suggestions, ValueChips container, upward-arrow send button (Defect 9)
  if (stateId.includes('ask-open') || stateId.includes('both-open')) {
    check('ask.sendUpArrow', plat.sendHasUpArrow, 'send button must use upward arrow SVG');
    check('ask.suggestionsPresent', plat.suggestCount >= 3, `count=${plat.suggestCount}`);
    if (!stateId.includes('320')) {
      check('ask.valueChipsPresent', plat.hasChipContainer, `container=${plat.hasChipContainer} chips=${plat.chipCount}`);
    }
  }

  // 7. Home entry link typography (Defect 11)
  if (stateId === 'closed-1440-light' && plat.entryLinkStyle) {
    check('entryLink.noUnderline', plat.entryLinkStyle.textDecorationLine === 'none', `got=${plat.entryLinkStyle.textDecorationLine}`);
    check('entryLink.fontSize20', Math.abs(plat.entryLinkStyle.fontSize - 20) <= 1, `got=${plat.entryLinkStyle.fontSize}`);
  }

  // 8. Column boundary mid-height scanline (desktop 1440 states)
  if (refState.boundaryScanline && stateId.includes('1440') && !stateId.includes('past')) {
    let mismatches = 0;
    const details: string[] = [];
    for (let i = 0; i < Math.min(refState.boundaryScanline.length, platScanline.length); i++) {
      const rBg = normColor(refState.boundaryScanline[i].bg);
      const pBg = normColor(platScanline[i].bg);
      if (rBg !== pBg) {
        mismatches++;
        details.push(`x=${platScanline[i].x}(ref=${rBg},plat=${pBg})`);
      }
    }
    check('boundary.scanline', mismatches === 0, `mismatches=${mismatches}/${platScanline.length} ${details.join(' ')}`);
  }

  return diffs;
}

test.describe('WP-19.4a + Round 9 Exhaustive Parity Harness (K186, K190, K191)', () => {
  test('K186/K190: Exhaustive matrix compares geometry, styles, pseudos, strings & extras against reference-goldens.json', async ({ page }) => {
    if (!process.env.REFERENCE_DIR) {
      console.warn('[parity] REFERENCE_DIR is unset — comparing platform against committed tests/parity/reference-goldens.json.');
    }
    const goldens = JSON.parse(readFileSync(GOLDENS_PATH, 'utf8'));
    const deviationsFile = JSON.parse(readFileSync(DEVIATIONS_PATH, 'utf8'));
    const registered = new Set<string>((deviationsFile.deviations || []).map((d: any) => d.key));

    const allDiffs: Record<string, string[]> = {};
    const runCheck = async (stateId: string, urlPath: string, width: number, height: number, theme: 'light' | 'dark', setup?: () => Promise<void>) => {
      await page.setViewportSize({ width, height });
      await page.goto(urlPath, { waitUntil: 'load' });
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      if (setup) await setup();
      await page.waitForTimeout(700);
      const plat = await extractPlatformState(page);
      const scanline = await sampleBoundaryScanline(page, width);
      allDiffs[stateId] = diffStateAgainstGolden(stateId, goldens.states[stateId], plat, scanline, registered);
    };

    // Desktop 1440 light & dark
    await runCheck('closed-1440-light', '/', 1440, 900, 'light');
    await runCheck('rail-open-1440-light', '/?timeline=1', 1440, 900, 'light');
    await runCheck('both-open-1440-light', '/?timeline=1&ask=1', 1440, 900, 'light');
    await runCheck('ask-open-1440-light', '/?ask=1', 1440, 900, 'light');
    await runCheck('past-rail-closed-1440-light', '/?as_of=2024-03-31T23:59:59Z', 1440, 900, 'light');
    await runCheck('past-rail-open-1440-light', '/?timeline=1&as_of=2024-03-31T23:59:59Z', 1440, 900, 'light');
    await runCheck('closed-1440-dark', '/', 1440, 900, 'dark');
    await runCheck('both-open-1440-dark', '/?timeline=1&ask=1', 1440, 900, 'dark');

    // Mobile 320 light & dark
    await runCheck('closed-320-light', '/', 320, 680, 'light');
    await runCheck('past-rail-closed-320-light', '/?as_of=2024-03-31T23:59:59Z', 320, 680, 'light');
    await runCheck('bottom-sheet-rail-320-light', '/?timeline=1', 320, 680, 'light');
    await runCheck('bottom-sheet-ask-320-light', '/?ask=1', 320, 680, 'light');
    await runCheck('bottom-sheet-ask-320-dark', '/?ask=1', 320, 680, 'dark');

    // Breakpoint widths
    for (const w of [600, 900, 901, 1180, 1181, 1920]) {
      await runCheck(`closed-${w}-light`, '/', w, 900, 'light');
    }

    const summary = Object.fromEntries(Object.entries(allDiffs).map(([k, v]) => [k, v.length]));
    const totalDiffs = Object.values(summary).reduce((a, b) => a + b, 0);
    const uniqueDefectKinds = new Set(Object.values(allDiffs).flat().map((d) => d.split(':')[1]?.split(' ')[0])).size;
    console.log('[Round 9 Exhaustive Parity Matrix]', JSON.stringify({ totalDiffs, uniqueDefectKinds, summary }, null, 2));

    if (process.env.PARITY_STRICT === '1') {
      expect(totalDiffs, JSON.stringify(allDiffs, null, 2)).toBe(0);
    } else {
      // Pre-skin main canary proof: widened harness MUST catch >= 11 distinct defect kinds
      expect(uniqueDefectKinds).toBeGreaterThanOrEqual(11);
      expect(totalDiffs).toBeGreaterThanOrEqual(20);
    }
  });
});
