import { escapeHtml, parseAsOfDate } from '../lib/html.js';
import type { AskEntryContext, PublicFrameContext } from '../lib/public-frame-context.js';
import { renderVerticalStrataRailHtml } from '../components/strata-timeline-rail.js';
import { renderPublicTimeBanner } from '../components/feedback.js';
import { formatMonthYear, STRINGS_EN } from '../strings.js';

const ICON_SEND =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 19V6m-5.5 5L12 5.5 17.5 11"/></svg>';

const ICON_CLOCK =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';

const ICON_ASK =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>';

const ICON_MENU =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/></svg>';

const ICON_RSS =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/></svg>';

const ICON_CLOSE =
  '<svg class="pub-blob-close" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6l-12 12"/></svg>';

export { ICON_CLOCK, ICON_ASK, ICON_MENU, ICON_RSS, ICON_CLOSE };

export function renderCornerTogglesHtml(_frameCtx?: PublicFrameContext): string {
  return `<button type="button" id="pub-timeline-trigger" data-c="Toggle" class="pub-blob-btn pub-blob-btn-left pub-panel-toggle" aria-label="Toggle time rail" aria-expanded="false" aria-controls="pub-time-rail-content" title="Time rail"><span class="pub-blob-glyph">${ICON_CLOCK}</span>${ICON_CLOSE}</button>
    <button type="button" id="pub-ask-trigger" data-c="Toggle" class="pub-blob-btn pub-blob-btn-right pub-panel-toggle" aria-label="Toggle conversation panel" aria-expanded="false" aria-controls="pub-ask-panel-content" title="Ask"><span class="pub-blob-glyph">${ICON_ASK}</span>${ICON_CLOSE}</button>`;
}

export function extractEntryScopeSlug(activePath: string): string | null {
  const m = /^\/(?:work|writing|build)\/([^/?#]+)/.exec(activePath);
  return m ? decodeURIComponent(m[1]) : null;
}

export function renderTimeBannerHtml(
  frameCtx?: PublicFrameContext,
  activePath: string = '/'
): string {
  const asOfInfo = frameCtx?.strataTimelineData?.asOfInfo ?? parseAsOfDate(frameCtx?.asOfParam);
  const isPast = Boolean(asOfInfo && asOfInfo.valid);
  const safePath = (frameCtx?.currentPath || activePath || '/').split('?')[0] || '/';
  const label = isPast && asOfInfo ? formatMonthYear(asOfInfo.raw) : 'Today';
  return renderPublicTimeBanner(label, safePath, { isPast });
}

export function renderTimeRailPanelHtml(
  frameCtx?: PublicFrameContext,
  activePath: string = '/'
): string {
  const currentPath = frameCtx?.currentPath || activePath || '/';
  const asOfInfo = frameCtx?.strataTimelineData?.asOfInfo ?? parseAsOfDate(frameCtx?.asOfParam);
  const isHistorical = Boolean(asOfInfo && asOfInfo.valid);
  const dateLabel = isHistorical && asOfInfo ? formatMonthYear(asOfInfo.raw) : 'Today';
  const bodyHtml = renderVerticalStrataRailHtml(frameCtx?.strataTimelineData, currentPath);

  return `<aside id="pub-time-rail" data-c="SidePanel" data-panel="timeline" data-open="false" data-asof-active="${isHistorical ? 'true' : 'false'}" class="pub-side-panel pub-time-rail" aria-label="Timeline">
    <div id="pub-time-rail-content" class="pub-time-rail-body" inert>
      <div class="pub-rail-head">
        <p class="pub-rail-head-kicker">You are in</p>
        <strong id="pub-rail-date" class="pub-rail-head-date">${escapeHtml(dateLabel)}</strong>
      </div>
      <div class="pub-track" id="pub-track" data-c="TimeReel">
        ${bodyHtml}
      </div>
    </div>
  </aside>`;
}

export function splitFacetValues(facets: Array<{ key: string; value: string }>): Array<{ key: string; values: string[] }> {
  const byKey = new Map<string, string[]>();
  for (const f of facets) {
    const key = String(f.key || '').trim();
    if (!key) continue;
    const parts = String(f.value || '')
      .split(/[,+]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) continue;
    const list = byKey.get(key) ?? [];
    for (const part of parts) {
      if (!list.includes(part)) list.push(part);
    }
    byKey.set(key, list);
  }
  return Array.from(byKey.entries()).map(([key, values]) => ({ key, values }));
}

export function renderAskPanelHtml(
  activePath: string,
  frameCtx?: PublicFrameContext,
  askEntryContext?: AskEntryContext
): string {
  const effectiveEntry = askEntryContext ?? frameCtx?.askEntryContext;
  const scopeSlug = effectiveEntry?.slug ?? extractEntryScopeSlug(activePath);
  const isEntryPage = Boolean(scopeSlug);
  const scopeAttr = scopeSlug ? ` data-scope-slug="${escapeHtml(scopeSlug)}"` : '';
  const asOfInfo = frameCtx?.strataTimelineData?.asOfInfo ?? parseAsOfDate(frameCtx?.asOfParam);
  const isHistorical = Boolean(asOfInfo && asOfInfo.valid);
  const asOfDisplay = isHistorical && asOfInfo ? formatMonthYear(asOfInfo.raw) : 'Today';
  const hasPublishedEntries = frameCtx?.hasPublishedEntries !== false;
  const chatCopy = STRINGS_EN.askChat;

  const scopeControlHtml = isEntryPage
    ? `<div class="pub-ask-scope" role="group" aria-label="Question scope" data-ask-scope="entry">
        <button type="button" id="pub-ask-scope-entry" class="pub-ask-scope-btn" data-scope-value="entry" aria-pressed="true">This entry</button>
        <button type="button" id="pub-ask-scope-all" class="pub-ask-scope-btn" data-scope-value="everything" aria-pressed="false">Everything</button>
      </div>`
    : '';

  const groupedFacets = splitFacetValues(effectiveEntry?.facets ?? []);
  const hasFacets = groupedFacets.length > 0 && hasPublishedEntries;
  const narrowChipsHtml = hasFacets
    ? `<div id="pub-narrow-chips" data-c="ValueChips" class="pub-narrow-chips" role="group" aria-label="${escapeHtml(chatCopy.narrowPopoverTitle)}">
        ${groupedFacets
          .flatMap((group) =>
            group.values.map(
              (val) => `<button type="button" class="pub-narrow-chip" aria-pressed="false" data-facet-key="${escapeHtml(group.key)}" data-facet-value="${escapeHtml(val)}">${escapeHtml(val)}</button>`
            )
          )
          .join('\n        ')}
      </div>`
    : `<div id="pub-narrow-chips" data-c="ValueChips" class="pub-narrow-chips" role="group" aria-label="${escapeHtml(chatCopy.narrowPopoverTitle)}"></div>`;

  const defaultPlaceholder = !hasPublishedEntries
    ? chatCopy.placeholderShort
    : isEntryPage
      ? chatCopy.placeholderEntry
      : chatCopy.placeholderAll;

  const initialThreadHtml = hasPublishedEntries
    ? ''
    : `<div data-c="EmptyState" data-empty-kind="empty" class="empty-state pub-empty">
          <p class="pub-empty-title pub-m-0">${escapeHtml(chatCopy.emptyPortfolioTitle)}</p>
          <p class="pub-muted pub-m-0">${escapeHtml(chatCopy.emptyPortfolioBody)}</p>
        </div>`;

  const initialSendReason = hasPublishedEntries ? chatCopy.composerDisabledBlank : chatCopy.composerDisabledEmpty;

  return `<aside id="pub-ask-panel" data-c="SidePanel" data-panel="ask" data-open="false" data-has-entries="${hasPublishedEntries ? 'true' : 'false'}" data-asof-display="${escapeHtml(asOfDisplay)}" class="pub-side-panel pub-ask-panel" aria-label="Conversation panel"${scopeAttr} data-active-scope="${isEntryPage ? 'entry' : 'everything'}">
    <div id="pub-ask-panel-content" class="pub-ask-panel-body" inert>
      <div class="pub-ask-context-bar">
        <div class="pub-ask-asof-row">
          <h2 class="pub-ask-head-title">${escapeHtml(chatCopy.asOfHeadingPrefix)}
            <button type="button" id="pub-ask-date-badge" class="pub-ask-head-date-btn" title="Change viewing date">${escapeHtml(asOfDisplay)}</button>
          </h2>
          <button type="button" id="pub-ask-change-date" class="visually-hidden">Change</button>
        </div>
        ${scopeControlHtml}
      </div>
      <div id="pub-ask-thread" data-c="ChatThread" role="log" aria-live="polite" aria-label="Conversation" class="pub-chat-thread">
        ${initialThreadHtml}
      </div>
      <div id="pub-ask-composer-wrap" data-c="Composer" class="pub-composer-wrap">
        ${narrowChipsHtml}
        <form id="pub-ask-panel-form" action="/" method="get" class="pub-composer">
          <input type="hidden" name="ask" value="1" />
          <div id="pub-composer-toolbar" class="pub-composer-toolbar" hidden>
            <span id="pub-ask-char-count" class="pub-composer-counter" hidden></span>
          </div>
          <div class="pub-composer-input-row">
            <label for="pub-ask-panel-q" class="visually-hidden">Your question</label>
            <textarea id="pub-ask-panel-q" name="q" rows="1" maxlength="500" class="pub-composer-input" placeholder="${escapeHtml(defaultPlaceholder)}" aria-describedby="pub-ask-send-reason"${hasPublishedEntries ? '' : ' disabled'}></textarea>
            <button type="submit" id="pub-ask-panel-submit" class="pub-send-btn" aria-label="${escapeHtml(chatCopy.sendAriaLabel)}" aria-disabled="true" aria-describedby="pub-ask-send-reason">${ICON_SEND}</button>
          </div>
          <span id="pub-ask-send-reason" class="visually-hidden">${escapeHtml(initialSendReason)}</span>
        </form>
        <p class="pub-composer-caption">${escapeHtml(chatCopy.composerCaption)}</p>
      </div>
    </div>
  </aside>`;
}

export function renderMenuSheetHtml(activePath: string): string {
  const destinations = [
    { href: '/about', label: 'About' },
    { href: '/work', label: 'Work' },
    { href: '/writing', label: 'Writing' },
    { href: '/build', label: 'Build' },
    { href: '/book', label: 'Book' },
  ];
  const linksHtml = destinations
    .map(
      (item) =>
        `<a href="${item.href}" class="pub-menu-sheet-link"${
          activePath === item.href || (item.href !== '/' && activePath.startsWith(item.href)) ? ' aria-current="page"' : ''
        }>${item.label}</a>`
    )
    .join('\n        ');
  return `<div id="pub-menu-sheet" data-c="MenuSheet" class="pub-menu-sheet" hidden>
    <div class="pub-menu-sheet-scrim" data-menu-close="true"></div>
    <div class="pub-menu-sheet-panel" role="dialog" aria-modal="true" aria-label="Site navigation">
      <div class="pub-menu-sheet-section" data-menu-section="timeline">
        <button type="button" id="pub-menu-timeline-btn" class="pub-menu-sheet-action" aria-controls="pub-time-rail">${ICON_CLOCK}<span>Time rail</span></button>
      </div>
      <nav aria-label="Mobile navigation" class="pub-menu-sheet-nav" data-menu-section="tabs">
        ${linksHtml}
      </nav>
      <div class="pub-menu-sheet-section" data-menu-section="ask">
        <button type="button" id="pub-menu-ask-btn" class="pub-menu-sheet-action" aria-controls="pub-ask-panel">${ICON_ASK}<span>Ask</span></button>
      </div>
    </div>
  </div>`;
}

export const PUBLIC_SHELL_INTERACTION_SCRIPT = `
(function() {
  var $ = (id) => document.getElementById(id);
  var on = (t, ev, fn, o) => { if (t) t.addEventListener(ev, fn, o); };
  var sa = (t, k, v) => { if (!t) return null; if (v === undefined) return t.getAttribute(k); if (v === null) t.removeAttribute(k); else t.setAttribute(k, String(v)); };
  var mk = (tag, cls, txt) => { var n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
  var frame = $('pub-frame'), hdr = document.querySelector('.pub-header'), mainEl = $('main-content');
  var rail = $('pub-time-rail'), railBody = $('pub-time-rail-content');
  var askP = $('pub-ask-panel'), askBody = $('pub-ask-panel-content'), scrim = $('pub-panel-scrim');
  var tlBtn = $('pub-timeline-trigger'), askBtn = $('pub-ask-trigger');
  var menuBtn = $('pub-menu-btn'), navMenu = $('pub-nav-menu'), menuSheet = $('pub-menu-sheet');
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
  var SPINNER_SVG = '<svg class="pub-btn-spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';

  var st = { timeline: false, ask: false, menu: false }, stack = [], openers = { timeline: null, ask: null }, mOpener = null;
  var isOv = () => innerWidth <= 900;
  var isSp = () => innerWidth > 900 && innerWidth <= 1180;
  var getFoc = (r) => r ? Array.from(r.querySelectorAll(FOCUSABLE)).filter((el) => !el.hasAttribute('hidden') && el.offsetParent !== null) : [];
  var rmStack = (w) => { stack = stack.filter((k) => k !== w); };
  var pushStack = (w) => { rmStack(w); stack.push(w); };

  var syncScroll = () => sa(hdr, 'data-scrolled', scrollY > 0 ? 'true' : null);
  syncScroll();
  on(window, 'scroll', syncScroll, { passive: true });

  function capAnc() {
    if (isOv() || !mainEl) return null;
    var hb = hdr ? hdr.getBoundingClientRect().bottom : 0, els = mainEl.querySelectorAll('h1,h2,h3,p,li,section,article,figure');
    for (var i = 0; i < els.length; i++) {
      var r = els[i].getBoundingClientRect();
      if (r.height > 0 && r.bottom > hb + 4 && r.top >= hb - 40) return { el: els[i], top: r.top };
    }
    return null;
  }

  function resAnc(anc) {
    if (!anc || !anc.el || isOv()) return;
    var fix = function() { var d = anc.el.getBoundingClientRect().top - anc.top; if (Math.abs(d) > 0.5) scrollBy(0, d); };
    if (frame) void frame.offsetHeight;
    fix(); requestAnimationFrame(fix); setTimeout(fix, 180);
  }

  function syncOv() {
    var ov = isOv();
    [[rail, st.timeline], [askP, st.ask]].forEach(function(p) {
      var d = ov && p[1];
      sa(p[0], 'role', d ? 'dialog' : null);
      sa(p[0], 'aria-modal', d ? 'true' : null);
    });
    document.documentElement.classList.toggle('pub-scroll-lock', ov && (st.timeline || st.ask || st.menu));
  }

  function scrollStrata() {
    var v = railBody && st.timeline && railBody.querySelector('[data-viewing="true"]');
    if (v && v.scrollIntoView) try { v.scrollIntoView({ block: 'nearest' }); } catch (_) {}
  }

  var reelSheet = null;
  try {
    if (typeof CSSStyleSheet === 'function' && 'adoptedStyleSheets' in document) {
      reelSheet = new CSSStyleSheet();
      document.adoptedStyleSheets = [].concat(document.adoptedStyleSheets, [reelSheet]);
    }
  } catch (_) {}

  var pubTrackEl = $('pub-track'), pubNodesEl = $('pub-nodes'), pubHandleEl = $('pub-handle'), pubRailDateEl = $('pub-rail-date');
  var reducedMq = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  var rAnc = [], rH = 0, rY = 0, rTgt = 0, rVel = 0, rPeek = 0, rDrag = null;
  var rScrub = false, rNoClick = 0, rRaf = 0, rLast = 0, rTmr = 0, rWhY = 0, rWhT = 0;
  var initYm = ((new URLSearchParams(location.search)).get('as_of') || '').slice(0, 7);
  var clampN = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  var monthDate = (m, end) => new Date(Date.UTC(1970, m - 23640 + (end ? 1 : 0), end ? 0 : 1));
  var parseYm = (s) => (/^\\d{4}-\\d{2}/.test(s || '') ? (+s.slice(0, 4)) * 12 + (+s.slice(5, 7)) - 1 : null);
  var interp = (val, from, to) => {
    var n = rAnc.length;
    if (n < 2) return n ? rAnc[0][to] : 0;
    var i = 0, desc = from === 'm';
    while (i < n - 2 && (desc ? val < rAnc[i + 1][from] : val > rAnc[i + 1][from])) i++;
    var a = rAnc[i], b = rAnc[i + 1];
    return a[to] + (b[to] - a[to]) * clampN((val - a[from]) / ((b[from] - a[from]) || 1), 0, 1);
  };
  var paintReel = () => {
    if (!rAnc.length || !rH || !reelSheet) return;
    reelSheet.replaceSync('#pub-nodes{transform:translate3d(0,' + (rH * 0.26 - rY + rPeek).toFixed(1) + 'px,0);}' +
      (rPeek ? '#pub-handle{top:' + (rH * 0.26 + rPeek).toFixed(1) + 'px;}' : ''));
  };
  var syncReel = (mVal, dom) => {
    if (!rAnc.length) return;
    var loM = rAnc[rAnc.length - 1].m, hiM = rAnc[0].m, m = clampN(Math.round(mVal), loM, hiM), isNow = m >= hiM;
    var lbl = isNow ? 'Today' : monthDate(m, false).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    sa(pubHandleEl, 'aria-valuemin', loM);
    sa(pubHandleEl, 'aria-valuemax', hiM);
    sa(pubHandleEl, 'aria-valuenow', m);
    sa(pubHandleEl, 'aria-valuetext', lbl);
    if (!dom) return;
    if (pubRailDateEl) pubRailDateEl.textContent = lbl;
    var rIdx = isNow ? 0 : rAnc.length - 1;
    if (!isNow) for (var k = 1; k < rAnc.length; k++) if (rAnc[k].m <= m) { rIdx = k; break; }
    rAnc.forEach((a, j) => {
      var rd = j === rIdx, fut = !isNow && j > 0 && a.m > m;
      a.li.classList.toggle('reading', rd);
      a.li.classList.toggle('future', fut);
      sa(a.li, 'data-reading', rd ? 'true' : null);
      sa(a.li, 'data-future', fut ? 'true' : null);
    });
  };
  var commitReel = (mVal) => {
    if (!rAnc.length) return;
    var m = clampN(Math.round(mVal), rAnc[rAnc.length - 1].m, rAnc[0].m), isNow = m >= rAnc[0].m;
    var ym = isNow ? '' : monthDate(m, false).toISOString().slice(0, 7);
    if (ym === (/^\\d{4}-\\d{2}$/.test(initYm) ? initYm : '')) return;
    var u = new URL(location.href);
    u.searchParams.set('timeline', '1');
    if (isNow) u.searchParams.delete('as_of');
    else u.searchParams.set('as_of', monthDate(m, true).toISOString().slice(0, 10) + 'T23:59:59Z');
    location.assign(u.pathname + u.search + u.hash);
  };
  var tickReel = (now) => {
    var dt = clampN((now - rLast) / 1000, 0.001, 0.05);
    rLast = now;
    rVel += ((rTgt - rY) * (rDrag ? 120 : 38) - rVel * (rDrag ? 20 : 10.5)) * dt;
    rY = clampN(rY + rVel * dt, rAnc[0].y, rAnc[rAnc.length - 1].y);
    paintReel();
    syncReel(interp(rY, 'y', 'm'), true);
    if (Math.abs(rTgt - rY) < 0.25 && Math.abs(rVel) < 0.5) {
      rY = rTgt; rVel = 0; paintReel(); syncReel(interp(rY, 'y', 'm'), true); rRaf = 0; return;
    }
    rRaf = requestAnimationFrame(tickReel);
  };
  var goReelY = (y, ms) => {
    if (!rAnc.length) return;
    rScrub = true;
    rTgt = clampN(y, rAnc[0].y, rAnc[rAnc.length - 1].y);
    syncReel(interp(rTgt, 'y', 'm'), true);
    if (reducedMq && reducedMq.matches) {
      if (rRaf) { cancelAnimationFrame(rRaf); rRaf = 0; }
      rY = rTgt; rVel = 0; paintReel();
    } else if (!rRaf) { rLast = performance.now(); rRaf = requestAnimationFrame(tickReel); }
    if (ms) {
      clearTimeout(rTmr);
      rTmr = setTimeout(() => { if (!rDrag) commitReel(interp(rTgt, 'y', 'm')); }, ms);
    }
  };

  function alignTimelineReel() {
    if (!pubTrackEl || !pubNodesEl || !pubTrackEl.clientHeight) return;
    rH = pubTrackEl.clientHeight;
    var els = Array.from(pubNodesEl.querySelectorAll('.pub-node'));
    if (!els.length) return;
    var td = new Date(), nowM = td.getUTCFullYear() * 12 + td.getUTCMonth();
    rAnc = els.map(function(li) {
      var ym = sa(li, 'data-ym') || '', m = sa(li, 'data-strata-node') === 'now' ? null : parseYm(ym);
      if (m !== null && m > nowM) nowM = m;
      return { li: li, ym: ym, m: m, y: li.offsetTop + 13 };
    });
    rAnc.forEach(function(a) { if (a.m === null) a.m = nowM; });
    var loY = rAnc[0].y, hiY = rAnc[rAnc.length - 1].y;
    if (!rScrub) {
      var rd = pubNodesEl.querySelector('[data-reading="true"], .reading') || els[0];
      var sY = rd ? rd.offsetTop + 13 : loY, ai = parseYm(initYm);
      if (ai !== null) {
        var ex = rAnc.find(function(a) { return a.ym === initYm; });
        sY = ex ? ex.y : interp(ai, 'm', 'y');
      }
      rY = rTgt = clampN(sY, loY, hiY);
    } else {
      rY = clampN(rY, loY, hiY); rTgt = clampN(rTgt, loY, hiY);
    }
    paintReel();
    syncReel(interp(rY, 'y', 'm'), false);
  }

  if (pubTrackEl && pubNodesEl) {
    on(pubTrackEl, 'dragstart', (e) => e.preventDefault());
    on(pubTrackEl, 'pointerdown', (e) => {
      if (e.button !== 0 || !rAnc.length) return;
      clearTimeout(rTmr);
      rDrag = { y: e.clientY, from: rTgt, moved: false };
    });
    on(pubTrackEl, 'pointermove', (e) => {
      if (!rDrag) return;
      var dy = e.clientY - rDrag.y;
      if (!rDrag.moved) {
        if (Math.abs(dy) < 4) return;
        rDrag.moved = true;
        sa(pubTrackEl, 'data-dragging', 'true');
        try { pubTrackEl.setPointerCapture(e.pointerId); } catch (_) {}
      }
      goReelY(rDrag.from - dy, 0);
    });
    var endDrag = (e) => {
      if (!rDrag) return;
      var moved = rDrag.moved;
      rDrag = null;
      sa(pubTrackEl, 'data-dragging', null);
      if (e.type !== 'pointerup') return;
      if (moved) { rNoClick = Date.now() + 300; goReelY(rTgt, 450); }
      else if (!e.target || !e.target.closest || !e.target.closest('.pub-node-link, .pub-strata-link')) {
        goReelY(e.clientY - pubTrackEl.getBoundingClientRect().top - (rH * 0.26 - rY + rPeek), 450);
      }
    };
    on(pubTrackEl, 'pointerup', endDrag);
    on(pubTrackEl, 'pointercancel', endDrag);
    on(pubTrackEl, 'pointerleave', (e) => { if (rDrag && !rDrag.moved) endDrag(e); });
    on(pubTrackEl, 'click', (e) => { if (Date.now() < rNoClick) { e.preventDefault(); e.stopPropagation(); } }, true);
    on(pubTrackEl.parentElement || rail, 'wheel', (e) => {
      if (e.ctrlKey || !rAnc.length) return;
      e.preventDefault();
      if (e.timeStamp - rWhT > 200) rWhY = rTgt;
      rWhT = e.timeStamp;
      var unit = 1;
      if (e.deltaMode === 1) unit = 16;
      else if (e.deltaMode === 2) unit = rH;
      rWhY = clampN(rWhY + clampN(e.deltaY * unit, -120, 120) * 0.6, rAnc[0].y, rAnc[rAnc.length - 1].y);
      goReelY(rWhY, 650);
    }, { passive: false });
    on(pubHandleEl, 'keydown', (e) => {
      if (!rAnc.length) return;
      var cur = Math.round(interp(rTgt, 'y', 'm'));
      var km = { ArrowDown: -1, ArrowLeft: -1, ArrowUp: 1, ArrowRight: 1, PageDown: -12, PageUp: 12 };
      if (km[e.key] !== undefined) { e.preventDefault(); goReelY(interp(clampN(cur + km[e.key], rAnc[rAnc.length - 1].m, rAnc[0].m), 'm', 'y'), 650); }
      else if (e.key === 'Home') { e.preventDefault(); goReelY(rAnc[0].y, 650); }
      else if (e.key === 'End') { e.preventDefault(); goReelY(rAnc[rAnc.length - 1].y, 650); }
      else if (e.key === 'Enter') { e.preventDefault(); clearTimeout(rTmr); commitReel(cur); }
    });
    pubNodesEl.querySelectorAll('.pub-node-link, .pub-strata-link').forEach((link) => {
      on(link, 'focus', () => {
        var li = link.closest('.pub-node');
        if (!li || !rH) return;
        var y = (li.offsetTop + 13) + rH * 0.26 - rY;
        rPeek = y < 20 ? (20 - y) : (y > rH - 60 ? (rH - 60 - y) : 0);
        paintReel();
      });
      on(link, 'blur', () => { if (rPeek) { rPeek = 0; paintReel(); } });
    });
  }

  if (pubTrackEl && typeof ResizeObserver === 'function') {
    new ResizeObserver(alignTimelineReel).observe(pubTrackEl);
  }
  if (frame && typeof MutationObserver === 'function') {
    new MutationObserver(function() {
      if (sa(frame, 'data-timeline-open') === 'true') alignTimelineReel();
      if (navMenu) {
        var mo = sa(navMenu, 'data-open') === 'true';
        if (sa(frame, 'data-menu-open') !== String(mo)) sa(frame, 'data-menu-open', mo);
      }
    }).observe(frame, { attributes: true, attributeFilter: ['data-timeline-open', 'data-menu-open'] });
    if (navMenu) {
      new MutationObserver(function() { sa(frame, 'data-menu-open', sa(navMenu, 'data-open') === 'true'); })
        .observe(navMenu, { attributes: true, attributeFilter: ['data-open'] });
    }
  }

  function syncUI() {
    if (isSp() && st.timeline && st.ask) {
      var old = stack[0] === 'ask' ? 'ask' : 'timeline';
      st[old] = false; rmStack(old);
    }
    sa(frame, 'data-timeline-open', st.timeline);
    sa(frame, 'data-ask-open', st.ask);
    sa(frame, 'data-menu-open', st.menu);
    sa(rail, 'data-open', st.timeline);
    if (railBody) railBody.inert = !st.timeline;
    sa(askP, 'data-open', st.ask);
    if (askBody) askBody.inert = !st.ask;
    sa(tlBtn, 'aria-expanded', st.timeline);
    sa(askBtn, 'aria-expanded', st.ask);
    sa(scrim, 'hidden', '');
    if (navMenu && menuBtn) {
      navMenu.classList.toggle('open', st.menu);
      sa(navMenu, 'data-open', st.menu);
      sa(menuBtn, 'aria-expanded', st.menu);
    }
    sa(menuSheet, 'hidden', '');
    syncOv();
    if (st.timeline) alignTimelineReel();
  }

  function openPanel(w, trig) {
    var anc = capAnc();
    openers[w] = trig || document.activeElement;
    st.menu = false;
    if (isSp() || isOv()) { var o = w === 'timeline' ? 'ask' : 'timeline'; st[o] = false; rmStack(o); }
    st[w] = true; pushStack(w); syncUI(); resAnc(anc);
    if (w === 'timeline') scrollStrata();
    var tp = w === 'timeline' ? rail : askP;
    if (isOv() && tp) {
      var fo = function() { var f = getFoc(tp); if (f.length) f[0].focus(); };
      fo(); requestAnimationFrame(fo); setTimeout(fo, 80);
    }
  }

  function closePanel(w, rf) {
    var anc = capAnc();
    st[w] = false; rmStack(w); syncUI(); resAnc(anc);
    if (rf) {
      var fb = isOv() ? menuBtn : (w === 'timeline' ? tlBtn : askBtn);
      var op = openers[w], t = (op && op.offsetParent !== null) ? op : fb;
      if (t && t.focus) t.focus();
      openers[w] = null;
    }
  }

  function togglePanel(w, trig) { if (st[w]) closePanel(w, true); else openPanel(w, trig); }
  function openMenu() { mOpener = menuBtn; st.menu = true; syncUI(); var f = getFoc(navMenu); if (f.length) f[0].focus(); }
  function closeMenu(rf) { st.menu = false; syncUI(); if (rf && mOpener && mOpener.focus) mOpener.focus(); mOpener = null; }

  on(document, 'click', (e) => {
    if (st.menu && navMenu && menuBtn && !navMenu.contains(e.target) && !menuBtn.contains(e.target)) closeMenu(true);
  });
  on(tlBtn, 'click', (e) => { e.preventDefault(); togglePanel('timeline', tlBtn); });
  on(askBtn, 'click', (e) => { e.preventDefault(); togglePanel('ask', askBtn); });
  on(menuBtn, 'click', () => { if (st.menu) closeMenu(true); else openMenu(); });
  on($('pub-menu-timeline-btn'), 'click', () => openPanel('timeline', menuBtn));
  on($('pub-menu-ask-btn'), 'click', () => openPanel('ask', menuBtn));
  on(scrim, 'click', () => {
    if (stack.length) closePanel(stack[stack.length - 1], true);
    else if (st.ask) closePanel('ask', true);
    else if (st.timeline) closePanel('timeline', true);
  });
  document.querySelectorAll('[data-menu-close]').forEach((el) => on(el, 'click', () => closeMenu(true)));

  if (rail) {
    var sLinks = Array.from(rail.querySelectorAll('[data-strata-focusable="true"]'));
    sLinks.forEach(function(link, idx) {
      link.addEventListener('keydown', function(e) {
        var t = -1;
        if (e.key === 'ArrowDown') t = Math.min(sLinks.length - 1, idx + 1);
        else if (e.key === 'ArrowUp') t = Math.max(0, idx - 1);
        else if (e.key === 'Home') t = 0;
        else if (e.key === 'End') t = sLinks.length - 1;
        else if (e.key === 'Enter') { e.preventDefault(); link.click(); return; }
        if (t !== -1 && t !== idx) { e.preventDefault(); sLinks[t].focus(); }
      });
    });
  }

  var ASK_KEY = 'lp_pub_ask_thread_v1', MAX_TURNS = 10, hasEnt = !askP || sa(askP, 'data-has-entries') !== 'false';
  on($('pub-ask-change-date'), 'click', function() { openPanel('timeline', $('pub-ask-change-date')); });
  on($('pub-ask-date-badge'), 'click', function() { openPanel('timeline', $('pub-ask-date-badge')); });

  var scopeBtns = askP ? Array.from(askP.querySelectorAll('.pub-ask-scope-btn')) : [];
  var askIn = $('pub-ask-panel-q'), askForm = $('pub-ask-panel-form'), askSub = $('pub-ask-panel-submit');
  var sendReason = $('pub-ask-send-reason'), thread = $('pub-ask-thread'), charCnt = $('pub-ask-char-count');
  var cBar = $('pub-composer-toolbar'), nWrap = $('pub-narrow-chips');
  var nChips = askP ? Array.from(askP.querySelectorAll('.pub-narrow-chip')) : [];
  var busy = false, items = [], turns = 0;
  var lastScope = (askP && sa(askP, 'data-active-scope')) || 'everything';
  var lastAsOf = (askP && sa(askP, 'data-asof-display')) || 'Today';

  function updSend() {
    if (!askSub || !askIn) return;
    var val = askIn.value || '', len = val.length;
    if (charCnt) {
      if (len >= 400) { charCnt.textContent = len + ' / 500'; sa(charCnt, 'hidden', null); sa(cBar, 'hidden', null); }
      else { sa(charCnt, 'hidden', ''); sa(cBar, 'hidden', ''); }
    }
    sa(askIn, 'rows', Math.min(6, Math.max(1, val.split('\\n').length, Math.ceil(Math.max(1, len) / 28))));
    var r = !hasEnt ? 'Questions open once entries are published.'
      : turns >= MAX_TURNS ? 'Conversation reached the 10-turn limit. Start a new conversation to continue.'
      : busy ? 'Waiting for the current answer.' : !val.trim() ? 'Type a question to send.' : '';
    sa(askSub, 'aria-disabled', r ? 'true' : null);
    if (sendReason) sendReason.textContent = r;
  }

  function saveTh() {
    try { sessionStorage.setItem(ASK_KEY, JSON.stringify({ items: items, lastScope: lastScope, lastAsOf: lastAsOf })); } catch (_) {}
  }

  function mkMsg(it) {
    if (it.kind === 'divider') { var d = mk('div', 'pub-chat-divider', it.text); sa(d, 'role', 'separator'); return d; }
    var art = mk('div', 'pub-chat-msg ' + (it.role === 'visitor' ? 'pub-chat-msg-visitor' : 'pub-chat-msg-system'));
    sa(art, 'data-c', 'ChatMessage'); sa(art, 'data-role', it.role);
    if (it.state) sa(art, 'data-state', it.state);
    if (it.state === 'pending') {
      sa(art, 'aria-busy', 'true');
      var row = mk('div', 'pub-chat-msg-pending-row'); row.innerHTML = SPINNER_SVG;
      row.appendChild(mk('span', '', it.text || 'Checking published entries...'));
      art.appendChild(row); return art;
    }
    if (it.role === 'system' && it.asOf && it.asOf !== 'Today') art.appendChild(mk('div', 'pub-chat-msg-meta', 'As of ' + it.asOf));
    art.appendChild(mk('p', it.role === 'visitor' ? 'pub-m-0' : 'pub-chat-msg-prose', it.text || ''));
    if (it.disclosure) art.appendChild(mk('p', 'pub-chat-disclosure', it.disclosure));
    if (Array.isArray(it.citations) && it.citations.length) {
      var w = mk('div', 'pub-chat-sources-wrap'), ul = mk('ul', 'pub-chat-sources');
      w.appendChild(mk('span', 'pub-panel-label', 'Sources'));
      it.citations.forEach(function(c) {
        var li = mk('li'), ds = c.date || c.published_at || '', t = c.title || c.slug || 'Source';
        var a = mk('a', 'pub-chat-source-link', ds ? (t + ' · ' + ds) : t);
        sa(a, 'href', c.href || ('/work/' + encodeURIComponent(c.slug || '')));
        li.appendChild(a); ul.appendChild(li);
      });
      w.appendChild(ul); art.appendChild(w);
    }
    if (it.state === 'no-answer') {
      var act = mk('div', 'pub-chat-msg-actions'), bk = mk('a', 'btn btn-secondary pub-chat-book-btn', 'Book a conversation');
      sa(bk, 'href', it.bookingUrl || ('/book?q=' + encodeURIComponent(it.query || '')));
      act.appendChild(bk); art.appendChild(act);
    }
    if (it.state === 'error') {
      var ea = mk('div', 'pub-chat-msg-actions'), rb = mk('button', 'pub-text-btn pub-chat-retry-btn', 'Retry');
      rb.type = 'button'; on(rb, 'click', function() { if (it.query) sendQ(it.query); });
      ea.appendChild(rb); art.appendChild(ea);
    }
    return art;
  }

  function renderTh() {
    if (!thread || !hasEnt) return;
    thread.innerHTML = ''; turns = 0;
    items.forEach(function(it) { if (it.kind === 'message' && it.role === 'visitor') turns++; thread.appendChild(mkMsg(it)); });
    updSend();
    thread.scrollTop = thread.scrollHeight;
  }

  function addDiv(text) {
    if (!turns) return;
    var last = items[items.length - 1];
    if (last && last.kind === 'divider' && last.text === text) return;
    items.push({ kind: 'divider', text: text }); saveTh(); renderTh();
  }

  if (hasEnt) {
    try {
      var raw = sessionStorage.getItem(ASK_KEY), p = raw && JSON.parse(raw);
      if (p && Array.isArray(p.items)) {
        items = p.items.filter(function(it) { return it && it.state !== 'pending'; });
        var cur = (askP && sa(askP, 'data-asof-display')) || 'Today';
        if (items.some(function(it) { return it.kind === 'message' && it.role === 'visitor'; }) && (p.lastAsOf || 'Today') !== cur) {
          items.push({ kind: 'divider', text: 'Now answering as of ' + cur });
        }
        lastAsOf = cur; renderTh();
      }
    } catch (_) {}
  }

  nChips.forEach((c) => on(c, 'click', () => sa(c, 'aria-pressed', sa(c, 'aria-pressed') === 'true' ? 'false' : 'true')));
  scopeBtns.forEach((btn) => {
    on(btn, 'click', () => {
      var v = sa(btn, 'data-scope-value') || 'everything';
      sa(askP, 'data-active-scope', v);
      scopeBtns.forEach((b) => sa(b, 'aria-pressed', b === btn));
      if (askIn && hasEnt) sa(askIn, 'placeholder', v === 'entry' ? 'Ask about this entry...' : 'Ask about this portfolio...');
      sa(nWrap, 'hidden', v === 'everything' ? '' : null);
      if (v !== lastScope) { lastScope = v; addDiv(v === 'entry' ? 'Now about this entry' : 'Now about everything'); }
    });
  });

  document.querySelectorAll('[data-pub-open-ask]').forEach((btn) => {
    on(btn, 'click', () => {
      if (sa(btn, 'data-pub-open-ask') === 'entry') { var eb = $('pub-ask-scope-entry'); if (eb) eb.click(); }
      openPanel('ask', btn);
      var f = () => { if (askIn && !askIn.disabled) try { askIn.focus({ preventScroll: true }); } catch (_) {} };
      f(); setTimeout(f, 50);
    });
  });

  function fmtWait(sec) {
    var s = Number(sec);
    if (!Number.isFinite(s) || s <= 0) return 'a minute';
    if (s < 60) return Math.ceil(s) + ' seconds';
    var m = Math.ceil(s / 60);
    return m < 2 ? '1 minute' : m + ' minutes';
  }

  async function sendQ(q) {
    var trimmed = String(q || '').trim();
    if (!hasEnt || busy || turns >= MAX_TURNS || !trimmed) return;
    busy = true;
    var sc = (askP && sa(askP, 'data-active-scope')) || 'everything';
    var slug = sc === 'entry' && askP ? sa(askP, 'data-scope-slug') : null;
    var ao = (new URLSearchParams(location.search)).get('as_of') || undefined;
    var aoDate = ao && ao.indexOf('T') !== -1 ? ao : (ao ? ao + 'T23:59:59Z' : undefined);
    var cur = (askP && sa(askP, 'data-asof-display')) || 'Today';
    var facets = {};
    if (sc === 'entry') nChips.forEach(function(c) {
      if (sa(c, 'aria-pressed') === 'true') {
        var k = sa(c, 'data-facet-key'), v = sa(c, 'data-facet-value');
        if (k && v) (facets[k] = facets[k] || []).push(v);
      }
    });
    var addSys = function(stName, txt, ex) { items.push(Object.assign({ kind: 'message', role: 'system', state: stName, asOf: cur, text: txt }, ex)); };
    items.push({ kind: 'message', role: 'visitor', text: trimmed });
    var pend = { kind: 'message', role: 'system', state: 'pending', text: 'Checking published entries...' };
    items.push(pend); renderTh();

    try {
      var res = await fetch('/api/ask', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed, scope_entry_slug: slug || undefined, as_of_date: aoDate, facets: facets })
      });
      var d = await res.json().catch(function() { return {}; });
      items = items.filter(function(it) { return it !== pend; });
      if (res.status === 429) {
        var rh = res.headers.get('Retry-After');
        addSys('rate-limited', 'Too many questions right now. Try again in ' + fmtWait(rh ? Number(rh) : Number(d.retryAfterSeconds || d.retry_after || 60)) + '.');
      } else if (res.status === 503 && (d.code === 'resting' || d.status === 'resting' || d.tier === 'resting' || /resting/i.test(String(d.message || d.error || '')))) {
        addSys('resting', 'The assistant is resting right now. Try again shortly.');
      } else if (!res.ok) {
        addSys('error', "Couldn't reach the assistant right now.", { query: trimmed });
      } else {
        var cits = Array.isArray(d.citations) ? d.citations : [];
        var noAns = d.tier === 'abstention' || d.tier === 'handoff' || d.tier === 'disabled' || d.tier === 'no_evidence' || (!cits.length && !d.answer);
        addSys(noAns ? 'no-answer' : 'answered', d.answer || d.message || "That isn't covered in the published entries yet.", {
          query: trimmed, disclosure: d.provider_disclosure || d.aiDisclosure || '', citations: cits,
          bookingUrl: d.bookingUrl || ('/book?q=' + encodeURIComponent(trimmed))
        });
      }
      if (turns >= MAX_TURNS) items.push({ kind: 'divider', text: 'Conversation reached the 10-turn limit. Start a new conversation to continue.' });
      lastAsOf = cur; saveTh();
    } catch (_) {
      items = items.filter(function(it) { return it !== pend; });
      addSys('error', "Couldn't reach the assistant right now.", { query: trimmed });
      saveTh();
    } finally { busy = false; renderTh(); }
  }

  function submitAsk() {
    if (!askIn || (askSub && sa(askSub, 'aria-disabled') === 'true')) return;
    var v = askIn.value.trim();
    if (!v) return;
    askIn.value = ''; updSend(); sendQ(v);
  }
  on(askIn, 'input', updSend);
  on(askIn, 'keydown', function(e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submitAsk(); } });
  on(askForm, 'submit', function(e) { e.preventDefault(); submitAsk(); });
  updSend();

  on(document, 'keydown', function(e) {
    if (e.key === 'Escape') {
      if (st.menu) { e.preventDefault(); closeMenu(true); return; }
      if (stack.length) { e.preventDefault(); closePanel(stack[stack.length - 1], true); return; }
    }
    if (e.key === 'Tab') {
      var ov = st.menu ? navMenu : (isOv() ? (st.ask ? askP : (st.timeline ? rail : null)) : null);
      var f = getFoc(ov);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  on(window, 'resize', syncUI);

  try {
    var ps = new URLSearchParams(location.search), qp = ps.get('q');
    if (qp && askIn) askIn.value = qp;
    if (ps.get('timeline') === '1') { st.timeline = true; pushStack('timeline'); }
    if (ps.get('ask') === '1') {
      if (isSp() || isOv()) { st.timeline = false; rmStack('timeline'); }
      st.ask = true; pushStack('ask');
    }
    syncUI();
    if (st.timeline) scrollStrata();
  } catch (_) {}

  requestAnimationFrame(function() { sa(frame, 'data-frame-ready', 'true'); });
})();
`;
