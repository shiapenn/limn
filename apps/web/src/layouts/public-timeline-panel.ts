import { escapeHtml, parseAsOfDate } from '../lib/html.js';
import type { PublicFrameContext } from '../lib/public-frame-context.js';
import { renderVerticalStrataRailHtml } from '../components/strata-timeline-rail.js';
import { renderPublicTimeBanner } from '../components/feedback.js';
import { formatMonthYear } from '../strings.js';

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

export const PUBLIC_TIMELINE_PANEL_SCRIPT = `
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
    }).observe(frame, { attributes: true, attributeFilter: ['data-timeline-open'] });
  }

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
`;
