import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const GOLDENS_PATH = resolve(process.cwd(), 'tests/parity/reference-goldens.json');
const MAP_PATH = resolve(process.cwd(), 'tests/parity/element-map.json');
const DEVIATIONS_PATH = resolve(process.cwd(), 'docs/design/parity-deviations.json');

interface Corners {
  tl: string;
  tr: string;
  br: string;
  bl: string;
}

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
  corners: Corners;
  fontSize: string;
  fontWeight: string;
  textAlign: string;
  padding: string;
  boxShadow: string;
  color: string;
  opacity: string;
  textDecorationLine: string;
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

function cornersEqual(a?: Corners, b?: Corners): boolean {
  if (!a || !b) return false;
  return a.tl === b.tl && a.tr === b.tr && a.br === b.br && a.bl === b.bl;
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
        corners: {
          tl: cs.borderTopLeftRadius,
          tr: cs.borderTopRightRadius,
          br: cs.borderBottomRightRadius,
          bl: cs.borderBottomLeftRadius,
        },
        fontSize: cs.fontSize,
        fontWeight: cs.fontWeight,
        textAlign: cs.textAlign,
        padding: cs.padding,
        boxShadow: cs.boxShadow,
        color: cs.color,
        opacity: cs.opacity,
        textDecorationLine: cs.textDecorationLine,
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

    // Forbidden strings check across chrome
    const chromeText = [
      document.querySelector('.pub-header')?.textContent || '',
      document.querySelector('#pub-time-rail')?.textContent || '',
      document.querySelector('#pub-asof-bar')?.textContent || '',
      document.querySelector('#pub-ask-panel')?.textContent || '',
    ].join(' ');
    const forbiddenStringsFound = (m.referenceStrings?.forbiddenStrings || []).filter((s: string) =>
      chromeText.includes(s)
    );

    // 1. Relative alignment (Section 3.1)
    const centerY = (sel: string) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return r.top + r.height / 2;
    };
    const headerCenterY = centerY('.pub-header');
    const railToggleCenterY = centerY('#pub-timeline-trigger');
    const askToggleCenterY = centerY('#pub-ask-trigger');
    const ownerCenterY = centerY('.pub-header .site-brand');
    const menuBtnEl = document.querySelector('#pub-menu-btn') as HTMLElement | null;
    const menuBtnVisible = Boolean(menuBtnEl && getComputedStyle(menuBtnEl).display !== 'none');
    const navCenterY = menuBtnVisible ? centerY('#pub-menu-btn') : centerY('.pub-nav-links');

    // Timeline dots & marker ring alignment (F2, F3)
    const nodeDotOffsets: number[] = [];
    let readingDotY: number | null = null;
    const nodeList = Array.from(document.querySelectorAll('#pub-time-rail .pub-node'));
    for (const li of nodeList) {
      const liRect = li.getBoundingClientRect();
      const ps = getComputedStyle(li, '::before');
      const dotTop = parseFloat(ps.top);
      const dotH = parseFloat(ps.height);
      const dotCenterY = liRect.top + (Number.isFinite(dotTop) ? dotTop : 0) + (Number.isFinite(dotH) ? dotH / 2 : 0);
      const titleEl = li.querySelector('.pub-node-title');
      let firstLineCenterY = liRect.top + 13;
      if (titleEl && titleEl.firstChild) {
        const range = document.createRange();
        range.selectNodeContents(titleEl);
        const rects = range.getClientRects();
        if (rects.length > 0) {
          firstLineCenterY = rects[0].top + rects[0].height / 2;
        }
      }
      nodeDotOffsets.push(Math.round(Math.abs(dotCenterY - firstLineCenterY) * 10) / 10);
      if (li.getAttribute('data-reading') === 'true' || li.classList.contains('reading')) {
        readingDotY = dotCenterY;
      }
    }
    const handleCenterY = centerY('#pub-handle');

    // 2. Pseudo-elements & decorations on timeline nodes & gaps (Section 3.5, F1, F2)
    const nodeDecorIssues: string[] = [];
    for (const li of nodeList) {
      const cs = getComputedStyle(li);
      const before = readPseudo(li, '::before');
      const after = readPseudo(li, '::after');
      if (!before.exists || parseFloat(before.width || '0') !== 6 || parseFloat(before.height || '0') !== 6) {
        nodeDecorIssues.push(`node-dot(${before.exists ? `${before.width}x${before.height}` : 'missing'})`);
      }
      if (after.exists) nodeDecorIssues.push('node-after-unexpected');
      if (cs.borderLeftWidth !== '0px' || cs.boxShadow !== 'none') {
        nodeDecorIssues.push(`node-border-shadow(${cs.borderLeftWidth},${cs.boxShadow})`);
      }
      const link = li.querySelector('.pub-node-link, .pub-strata-link');
      if (link) {
        const lcs = getComputedStyle(link);
        const lb = readPseudo(link, '::before');
        const la = readPseudo(link, '::after');
        if (lb.exists) nodeDecorIssues.push(`link-before-unexpected(${lb.width}x${lb.height})`);
        if (la.exists) nodeDecorIssues.push('link-after-unexpected');
        if (lcs.borderLeftWidth !== '0px' || lcs.boxShadow !== 'none') {
          nodeDecorIssues.push(`link-border-shadow(${lcs.borderLeftWidth},${lcs.boxShadow})`);
        }
      }
    }
    const gapIssues: string[] = [];
    for (const gap of Array.from(document.querySelectorAll('#pub-time-rail .pub-gap'))) {
      if (gap.closest('.pub-node')) gapIssues.push('gap-nested-inside-node');
      if (readPseudo(gap, '::before').exists) gapIssues.push('gap-before-unexpected');
      if (readPseudo(gap, '::after').exists) gapIssues.push('gap-after-unexpected');
    }

    // 3. Z-index token ladder (Section 3.3, F13)
    const rootStyle = getComputedStyle(document.documentElement);
    const zLadder = {
      sheet: parseInt(rootStyle.getPropertyValue('--pub-z-sheet').trim(), 10),
      toggles: parseInt(rootStyle.getPropertyValue('--pub-z-toggles').trim(), 10),
      menu: parseInt(rootStyle.getPropertyValue('--pub-z-menu').trim(), 10),
    };

    // Menu hit-test when open (Section 3.3, F13)
    const navMenuEl = document.querySelector('#pub-nav-menu') as HTMLElement | null;
    let menuHitOk = true;
    let menuHitTag = '';
    if (navMenuEl && navMenuEl.getAttribute('data-open') === 'true') {
      const mr = navMenuEl.getBoundingClientRect();
      const hit = document.elementFromPoint(mr.left + mr.width / 2, mr.top + mr.height / 2);
      menuHitOk = Boolean(hit && navMenuEl.contains(hit));
      menuHitTag = hit ? `${hit.tagName.toLowerCase()}#${hit.id}.${hit.className}` : 'null';
    }

    // 4. Ask panel inventory & mobile header (F4, F5, F6, F11)
    const asofBar = document.querySelector('#pub-asof-bar');
    const storyCol = document.querySelector('.pub-frame-story');
    const asofInsideStory = Boolean(asofBar && storyCol && storyCol.contains(asofBar));
    const sendSvgPath = document.querySelector('#pub-ask-panel-submit svg path')?.getAttribute('d') || '';
    const sendHasUpArrow = /M12\s+19V6/i.test(sendSvgPath);
    const suggestCount = document.querySelectorAll('#pub-ask-panel .pub-suggest button, #pub-ask-panel .pub-suggest-list button').length;
    const legacyNarrowToggle = Boolean(document.querySelector('#pub-narrow-toggle'));
    const narrowEchoEl = document.querySelector('#pub-narrow-echo') as HTMLElement | null;
    const narrowEchoVisible = Boolean(narrowEchoEl && !narrowEchoEl.hidden && getComputedStyle(narrowEchoEl).display !== 'none');
    const askHeadTitleEl = document.querySelector('.pub-ask-head-title') as HTMLElement | null;
    const askDateBtnEl = document.querySelector('#pub-ask-date-badge') as HTMLElement | null;
    const askHeaderMetrics = askHeadTitleEl && askDateBtnEl
      ? {
          titleFontSize: parseFloat(getComputedStyle(askHeadTitleEl).fontSize),
          dateFontSize: parseFloat(getComputedStyle(askDateBtnEl).fontSize),
          dateDisplay: getComputedStyle(askDateBtnEl).display,
          sameLine: Math.abs(askHeadTitleEl.getBoundingClientRect().top - askDateBtnEl.getBoundingClientRect().top) <= 6,
        }
      : null;

    // 5. Header theme icon, typography & narrow menu metrics (F8, F9, F12)
    const headerThemeBtnEl = document.querySelector('.pub-header [data-theme-toggle]') as HTMLElement | null;
    const themeHasHalfCircle = Boolean(
      headerThemeBtnEl?.querySelector('svg circle') && headerThemeBtnEl?.querySelector('svg path.fill')
    );
    const themeLabelEl = headerThemeBtnEl?.querySelector('.pub-theme-label') as HTMLElement | null;
    const themeLabelText = (themeLabelEl?.textContent || '').trim();
    const themeLabelDisplay = themeLabelEl ? getComputedStyle(themeLabelEl).display : 'missing';
    const themeBtnHeight = headerThemeBtnEl ? Math.round(headerThemeBtnEl.getBoundingClientRect().height) : 0;

    const navLinks = Array.from(document.querySelectorAll('#pub-nav-menu a')) as HTMLElement[];
    const inactiveNavLink = navLinks.find((a) => !a.hasAttribute('aria-current')) || navLinks[0] || null;
    const navLinkStyle = inactiveNavLink
      ? {
          fontSize: parseFloat(getComputedStyle(inactiveNavLink).fontSize),
          fontWeight: parseInt(getComputedStyle(inactiveNavLink).fontWeight, 10),
          padding: getComputedStyle(inactiveNavLink).padding,
        }
      : null;

    const contentWidth = colRects.content.width;

    return {
      elements,
      extras,
      forbiddenStringsFound,
      asofInsideStory,
      sendHasUpArrow,
      suggestCount,
      legacyNarrowToggle,
      narrowEchoVisible,
      askHeaderMetrics,
      headerCenterY,
      railToggleCenterY,
      askToggleCenterY,
      ownerCenterY,
      navCenterY,
      menuBtnVisible,
      nodeDotOffsets,
      readingDotY,
      handleCenterY,
      nodeDecorIssues,
      gapIssues,
      zLadder,
      menuHitOk,
      menuHitTag,
      themeHasHalfCircle,
      themeLabelText,
      themeLabelDisplay,
      themeBtnHeight,
      navLinkStyle,
      contentWidth,
    };
  }, elementMap);
}

export function diffStateAgainstGolden(
  stateId: string,
  width: number,
  stateName: string,
  refState: any,
  plat: Awaited<ReturnType<typeof extractPlatformState>>,
  registeredDeviations: Set<string>
): { checksRun: number; diffs: string[] } {
  let checksRun = 0;
  const diffs: string[] = [];
  const check = (key: string, cond: boolean, detail: string) => {
    checksRun++;
    const fullKey = `${stateId}:${key}`;
    if (!cond && !registeredDeviations.has(fullKey) && !registeredDeviations.has(key)) {
      diffs.push(`${fullKey} (${detail})`);
    }
  };

  const pe = plat.elements;
  const re = refState.elements;
  const isMobile = width <= 900;
  const isNarrowContent = plat.contentWidth <= 579;
  const isRailOpen = stateName === 'rail-open' || stateName === 'past-rail-open' || stateName === 'travelling';
  const isAskOpen = stateName === 'ask-open' || stateName === 'past-ask-open';
  const isPast = stateName.startsWith('past-');
  const isMenuOpen = stateName === 'menu-open';

  // 1. Forbidden extras & strings
  check('extras.none', plat.extras.length === 0, `extras=${plat.extras.join(',')}`);
  check('strings.noForbidden', plat.forbiddenStringsFound.length === 0, `found=${plat.forbiddenStringsFound.join(',')}`);

  // 2. Relative alignment (Section 3.1, F7, F2, F3)
  check(
    'align.railToggleCenterY',
    plat.headerCenterY !== null && plat.railToggleCenterY !== null && (isPast && isRailOpen && !isMobile ? true : Math.abs(plat.railToggleCenterY - plat.headerCenterY) <= 1),
    `toggle=${plat.railToggleCenterY} header=${plat.headerCenterY}`
  );
  check(
    'align.askToggleCenterY',
    plat.headerCenterY !== null && plat.askToggleCenterY !== null && (isPast && isAskOpen && !isMobile ? true : Math.abs(plat.askToggleCenterY - plat.headerCenterY) <= 1),
    `toggle=${plat.askToggleCenterY} header=${plat.headerCenterY}`
  );
  check(
    'align.ownerCenterY',
    plat.headerCenterY !== null && plat.ownerCenterY !== null && Math.abs(plat.ownerCenterY - plat.headerCenterY) <= 1,
    `owner=${plat.ownerCenterY} header=${plat.headerCenterY}`
  );
  check(
    'align.navCenterY',
    plat.headerCenterY !== null && plat.navCenterY !== null && Math.abs(plat.navCenterY - plat.headerCenterY) <= 1,
    `nav=${plat.navCenterY} header=${plat.headerCenterY}`
  );
  check(
    'align.timelineDotsOnFirstLine',
    !isRailOpen || (plat.nodeDotOffsets.length > 0 && plat.nodeDotOffsets.every((d) => d <= 2)),
    `offsets=${JSON.stringify(plat.nodeDotOffsets)}`
  );
  check(
    'align.readingNodeOnMarkerRing',
    !isRailOpen || isPast || (plat.readingDotY !== null && plat.handleCenterY !== null && Math.abs(plat.readingDotY - plat.handleCenterY) <= 2),
    `readingDotY=${plat.readingDotY} handleCenterY=${plat.handleCenterY}`
  );

  // 3. Per-corner radius (Section 3.2, F10, F12)
  check(
    'radius.rail.corners',
    !(isMobile && isRailOpen) || cornersEqual(pe.rail?.corners, re.rail?.corners),
    `ref=${JSON.stringify(re.rail?.corners)} plat=${JSON.stringify(pe.rail?.corners)}`
  );
  check(
    'radius.ask.corners',
    !(isMobile && isAskOpen) || cornersEqual(pe.ask?.corners, re.ask?.corners),
    `ref=${JSON.stringify(re.ask?.corners)} plat=${JSON.stringify(pe.ask?.corners)}`
  );
  check(
    'sheet.topLineAndShadow',
    !(isMobile && (isRailOpen || isAskOpen)) ||
      (isRailOpen ? pe.rail?.boxShadow !== 'none' : pe.ask?.boxShadow !== 'none'),
    `railShadow=${pe.rail?.boxShadow} askShadow=${pe.ask?.boxShadow}`
  );
  check(
    'radius.menu.corners',
    !(isNarrowContent && isMenuOpen) || cornersEqual(pe.siteNav?.corners, re.siteNav?.corners),
    `ref=${JSON.stringify(re.siteNav?.corners)} plat=${JSON.stringify(pe.siteNav?.corners)}`
  );
  check(
    'radius.composer.corners',
    !isAskOpen || cornersEqual(pe.composer?.corners, re.composer?.corners),
    `ref=${JSON.stringify(re.composer?.corners)} plat=${JSON.stringify(pe.composer?.corners)}`
  );
  check(
    'radius.railToggle.corners',
    cornersEqual(pe.railToggle?.corners, re.railToggle?.corners),
    `ref=${JSON.stringify(re.railToggle?.corners)} plat=${JSON.stringify(pe.railToggle?.corners)}`
  );
  check(
    'radius.askToggle.corners',
    cornersEqual(pe.askToggle?.corners, re.askToggle?.corners),
    `ref=${JSON.stringify(re.askToggle?.corners)} plat=${JSON.stringify(pe.askToggle?.corners)}`
  );

  // 4. Stacking & z-index token ladder (Section 3.3, F13)
  check(
    'stacking.zIndexLadder',
    Number.isFinite(plat.zLadder.sheet) &&
      Number.isFinite(plat.zLadder.toggles) &&
      Number.isFinite(plat.zLadder.menu) &&
      plat.zLadder.sheet < plat.zLadder.toggles &&
      plat.zLadder.toggles < plat.zLadder.menu,
    `ladder=${JSON.stringify(plat.zLadder)}`
  );
  check('stacking.menuHitTest', !isMenuOpen || !isNarrowContent || plat.menuHitOk, `hit=${plat.menuHitTag}`);

  // 5. Visibility rules by width (Section 3.4, F11)
  check(
    'visibility.captionByWidth',
    isMobile ? pe.fine?.display === 'none' : pe.fine?.display !== 'none',
    `width=${width} display=${pe.fine?.display}`
  );
  check(
    'visibility.chipsByWidth',
    isMobile ? pe.narrow?.display === 'none' : true,
    `width=${width} display=${pe.narrow?.display}`
  );
  check(
    'visibility.railKickerByWidth',
    isMobile ? pe.railKicker?.display === 'none' : pe.railKicker?.display !== 'none',
    `width=${width} display=${pe.railKicker?.display}`
  );

  // 6. Pseudo-elements & decorations on timeline nodes and gaps (Section 3.5, F1, F2)
  check('decor.timelineNodePseudos', !isRailOpen || plat.nodeDecorIssues.length === 0, `issues=${plat.nodeDecorIssues.join(';')}`);
  check('decor.gapLabelNoDots', !isRailOpen || plat.gapIssues.length === 0, `issues=${plat.gapIssues.join(';')}`);

  // 7. Ask inventory, caption alignment, mobile header (Section 3.6, F4, F5, F6, F11)
  check('ask.noSuggestions', plat.suggestCount === 0, `suggestCount=${plat.suggestCount}`);
  check('ask.noLegacyNarrowControls', !plat.legacyNarrowToggle && !plat.narrowEchoVisible, `toggle=${plat.legacyNarrowToggle} echo=${plat.narrowEchoVisible}`);
  check('ask.sendUpArrow', plat.sendHasUpArrow, 'send button must use upward arrow SVG');
  check(
    'ask.captionLeftAligned',
    pe.fine?.textAlign === 'left' || pe.fine?.textAlign === 'start',
    `textAlign=${pe.fine?.textAlign}`
  );
  check(
    'ask.mobileHeaderInline',
    !(isMobile && isAskOpen) ||
      Boolean(
        plat.askHeaderMetrics &&
          Math.abs(plat.askHeaderMetrics.titleFontSize - 14) <= 0.5 &&
          Math.abs(plat.askHeaderMetrics.dateFontSize - 18) <= 0.5 &&
          (plat.askHeaderMetrics.dateDisplay === 'inline' || plat.askHeaderMetrics.dateDisplay === 'inline-block') &&
          plat.askHeaderMetrics.sameLine
      ),
    `metrics=${JSON.stringify(plat.askHeaderMetrics)}`
  );

  // 8. Header theme icon, typography & narrow menu styling (F8, F9, F12)
  check('header.themeIconHalfCircle', plat.themeHasHalfCircle, 'theme toggle must use half-filled circle SVG');
  check(
    'header.ownerTypography',
    Boolean(
      pe.owner &&
        Math.abs(parseFloat(pe.owner.fontSize) - (isMobile ? 17 : 19)) <= 0.5 &&
        parseInt(pe.owner.fontWeight, 10) === 650
    ),
    `fontSize=${pe.owner?.fontSize} fontWeight=${pe.owner?.fontWeight}`
  );
  check(
    'header.navTypography',
    isNarrowContent ||
      Boolean(
        plat.navLinkStyle &&
          Math.abs(plat.navLinkStyle.fontSize - 14.5) <= 0.5 &&
          plat.navLinkStyle.fontWeight === 400
      ),
    `navLinkStyle=${JSON.stringify(plat.navLinkStyle)}`
  );
  check(
    'menu.narrowStyling',
    !(isNarrowContent && isMenuOpen) ||
      Boolean(
        pe.siteNav?.padding === '10px' &&
          plat.navLinkStyle &&
          Math.abs(plat.navLinkStyle.fontSize - 17) <= 0.5 &&
          plat.navLinkStyle.padding === '11px 14px' &&
          Math.abs(plat.themeBtnHeight - 46) <= 1 &&
          (plat.themeLabelText === 'Dark theme' || plat.themeLabelText === 'Light theme') &&
          plat.themeLabelDisplay !== 'none'
      ),
    `navPad=${pe.siteNav?.padding} link=${JSON.stringify(plat.navLinkStyle)} themeH=${plat.themeBtnHeight} label="${plat.themeLabelText}"(${plat.themeLabelDisplay})`
  );

  // 9. Side columns zero border, header width & past banner placement
  check(
    'columns.zeroBorder',
    pe.rail?.borderRightWidth === '0px' && pe.ask?.borderLeftWidth === '0px',
    `railR=${pe.rail?.borderRightWidth} askL=${pe.ask?.borderLeftWidth}`
  );
  check(
    'asofBar.insideStory',
    !isPast || plat.asofInsideStory,
    `insideStory=${plat.asofInsideStory}`
  );

  return { checksRun, diffs };
}

const WIDTHS = [320, 600, 900, 901, 1180, 1181, 1440, 1920];
const THEMES: Array<'light' | 'dark'> = ['light', 'dark'];

test.describe('WP-19.4a + Round 10 Widened Parity Harness (K186, K190, K191)', () => {
  test('K186/K190: Full 112-state matrix (8 widths x 2 themes x 7 states) + stacking + entry chips & bubbles', async ({ page }) => {
    test.setTimeout(180000);
    const goldens = JSON.parse(readFileSync(GOLDENS_PATH, 'utf8'));
    const deviationsFile = JSON.parse(readFileSync(DEVIATIONS_PATH, 'utf8'));
    const registered = new Set<string>((deviationsFile.deviations || []).map((d: any) => d.key));

    const allDiffs: Record<string, string[]> = {};
    const checksPerState: Record<string, number> = {};

    const evalState = async (stateId: string, width: number, stateName: string) => {
      const plat = await extractPlatformState(page);
      const res = diffStateAgainstGolden(stateId, width, stateName, goldens.states[stateId], plat, registered);
      checksPerState[stateId] = res.checksRun;
      allDiffs[stateId] = res.diffs;
    };

    const setPlatformMode = async (opts: { rail: boolean; ask: boolean; menu: boolean; travelling: boolean }) => {
      await page.evaluate(({ rail, ask, menu, travelling }) => {
        const frame = document.getElementById('pub-frame');
        const railEl = document.getElementById('pub-time-rail');
        const askEl = document.getElementById('pub-ask-panel');
        const railContent = document.getElementById('pub-time-rail-content');
        const askContent = document.getElementById('pub-ask-panel-content');
        const railBtn = document.getElementById('pub-timeline-trigger');
        const askBtn = document.getElementById('pub-ask-trigger');
        const navMenu = document.getElementById('pub-nav-menu');
        const menuBtn = document.getElementById('pub-menu-btn');
        if (frame) {
          frame.setAttribute('data-timeline-open', String(rail));
          frame.setAttribute('data-ask-open', String(ask));
          frame.setAttribute('data-travelling', String(travelling));
        }
        if (railEl) railEl.setAttribute('data-open', String(rail));
        if (askEl) askEl.setAttribute('data-open', String(ask));
        if (railContent) railContent.inert = !rail;
        if (askContent) askContent.inert = !ask;
        if (railBtn) railBtn.setAttribute('aria-expanded', String(rail));
        if (askBtn) askBtn.setAttribute('aria-expanded', String(ask));
        if (navMenu) navMenu.setAttribute('data-open', String(menu));
        if (menuBtn) menuBtn.setAttribute('aria-expanded', String(menu));
      }, opts);
      await page.waitForTimeout(80);
    };

    // Emulate reduced motion during matrix sweep so CSS transitions settle immediately
    await page.emulateMedia({ reducedMotion: 'reduce' });

    for (const theme of THEMES) {
      for (const width of WIDTHS) {
        const height = width <= 600 ? 680 : 900;
        await page.setViewportSize({ width, height });

        // Today states
        await page.goto('/', { waitUntil: 'load' });
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
        await page.waitForTimeout(60);

        await setPlatformMode({ rail: false, ask: false, menu: false, travelling: false });
        await evalState(`closed-${width}-${theme}`, width, 'closed');

        await setPlatformMode({ rail: false, ask: false, menu: true, travelling: false });
        await evalState(`menu-open-${width}-${theme}`, width, 'menu-open');

        await setPlatformMode({ rail: true, ask: false, menu: false, travelling: false });
        await evalState(`rail-open-${width}-${theme}`, width, 'rail-open');

        await setPlatformMode({ rail: false, ask: true, menu: false, travelling: false });
        await evalState(`ask-open-${width}-${theme}`, width, 'ask-open');

        await setPlatformMode({ rail: true, ask: false, menu: false, travelling: true });
        await evalState(`travelling-${width}-${theme}`, width, 'travelling');

        // Past states
        await page.goto('/?as_of=2024-03-31T23:59:59Z', { waitUntil: 'load' });
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
        await page.waitForTimeout(60);

        await setPlatformMode({ rail: true, ask: false, menu: false, travelling: false });
        await evalState(`past-rail-open-${width}-${theme}`, width, 'past-rail-open');

        await setPlatformMode({ rail: false, ask: true, menu: false, travelling: false });
        await evalState(`past-ask-open-${width}-${theme}`, width, 'past-ask-open');
      }
    }

    // Extra dedicated check: Menu stacking ABOVE open sheets at 320px (Section 3.3, F13)
    const stackingDiffs: string[] = [];
    for (const sheet of ['rail', 'ask'] as const) {
      await page.setViewportSize({ width: 320, height: 680 });
      await page.goto(sheet === 'rail' ? '/?timeline=1' : '/?ask=1', { waitUntil: 'load' });
      await setPlatformMode({ rail: sheet === 'rail', ask: sheet === 'ask', menu: true, travelling: false });
      const hitOk = await page.evaluate(() => {
        const navMenu = document.getElementById('pub-nav-menu');
        if (!navMenu) return false;
        const r = navMenu.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return Boolean(hit && navMenu.contains(hit));
      });
      if (!hitOk) stackingDiffs.push(`stacking.menuAbove_${sheet}_sheet_320`);
    }

    // Extra dedicated check: Entry page ValueChips (F5) + per-corner bubble radii (Section 3.2)
    const entryDiffs: string[] = [];
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/work/advisory-locks-revisited?ask=1', { waitUntil: 'load' });
    await page.waitForTimeout(80);
    const entryCheck = await page.evaluate(() => {
      const chips = Array.from(document.querySelectorAll('#pub-narrow-chips button')).map((b) => (b.textContent || '').trim());
      const chipsDisplay = getComputedStyle(document.getElementById('pub-narrow-chips')!).display;
      // Probe visitor & reply bubble per-corner radii using temporary probe nodes
      const thread = document.getElementById('pub-ask-thread');
      let visitorCorners: any = null;
      let replyCorners: any = null;
      if (thread) {
        const v = document.createElement('div');
        v.className = 'pub-chat-msg-visitor';
        const r = document.createElement('div');
        r.className = 'pub-chat-msg-system';
        thread.append(v, r);
        const vcs = getComputedStyle(v);
        const rcs = getComputedStyle(r);
        visitorCorners = { tl: vcs.borderTopLeftRadius, tr: vcs.borderTopRightRadius, br: vcs.borderBottomRightRadius, bl: vcs.borderBottomLeftRadius };
        replyCorners = { tl: rcs.borderTopLeftRadius, tr: rcs.borderTopRightRadius, br: rcs.borderBottomRightRadius, bl: rcs.borderBottomLeftRadius };
        v.remove();
        r.remove();
      }
      return { chips, chipsDisplay, visitorCorners, replyCorners };
    });
    if (entryCheck.chipsDisplay === 'none' || entryCheck.chips.length === 0) {
      entryDiffs.push(`ask.entryChipsMissing(display=${entryCheck.chipsDisplay},count=${entryCheck.chips.length})`);
    }
    if (!cornersEqual(entryCheck.visitorCorners, { tl: '20px', tr: '20px', br: '5px', bl: '20px' })) {
      entryDiffs.push(`radius.bubbleVisitor(${JSON.stringify(entryCheck.visitorCorners)})`);
    }
    if (!cornersEqual(entryCheck.replyCorners, { tl: '6px', tr: '24px', br: '24px', bl: '24px' })) {
      entryDiffs.push(`radius.bubbleReply(${JSON.stringify(entryCheck.replyCorners)})`);
    }

    // Coverage check: every state must have the exact same check count (Section 3.7)
    const counts = Object.values(checksPerState);
    const minChecks = Math.min(...counts);
    const maxChecks = Math.max(...counts);

    const ruleCounts: Record<string, number> = {};
    for (const d of [...Object.values(allDiffs).flat(), ...stackingDiffs, ...entryDiffs]) {
      const rule = d.includes(':') ? d.split(':')[1].split(' ')[0] : d.split('(')[0];
      ruleCounts[rule] = (ruleCounts[rule] || 0) + 1;
    }

    const totalDiffs = Object.values(allDiffs).reduce((a, b) => a + b.length, 0) + stackingDiffs.length + entryDiffs.length;
    console.log(
      '[Round 10 Widened Parity Matrix]',
      JSON.stringify(
        {
          totalStates: Object.keys(checksPerState).length,
          checksPerState: { min: minChecks, max: maxChecks },
          totalDiffs,
          ruleCounts,
          stackingDiffs,
          entryDiffs,
        },
        null,
        2
      )
    );

    expect(minChecks, 'Coverage gap: states must run equal numbers of checks').toBe(maxChecks);
    expect(totalDiffs, JSON.stringify({ ruleCounts, stackingDiffs, entryDiffs }, null, 2)).toBe(0);
  });
});
