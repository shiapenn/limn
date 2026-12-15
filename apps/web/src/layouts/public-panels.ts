import { escapeHtml, parseAsOfDate } from '../lib/html.js';
import type { AskEntryContext, PublicFrameContext } from '../lib/public-frame-context.js';
import { renderVerticalStrataRailHtml } from '../components/strata-timeline-rail.js';
import { renderPublicTimeBanner } from '../components/feedback.js';
import { formatMonthYear, STRINGS_EN } from '../strings.js';

const ICON_SEND =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>';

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

export function renderCornerTogglesHtml(frameCtx?: PublicFrameContext): string {
  const asOfInfo = frameCtx?.strataTimelineData?.asOfInfo ?? parseAsOfDate(frameCtx?.asOfParam);
  const isHistorical = Boolean(asOfInfo && asOfInfo.valid);
  const dotHtml = isHistorical ? '<span class="pub-strip-dot" aria-hidden="true"></span>' : '';
  return `<button type="button" id="pub-timeline-trigger" data-c="Toggle" class="pub-blob-btn pub-blob-btn-left pub-panel-toggle" aria-label="Toggle time rail" aria-expanded="false" aria-controls="pub-time-rail-content" title="Time rail"><span class="pub-blob-glyph">${ICON_CLOCK}</span>${ICON_CLOSE}${dotHtml}</button>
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
        <p class="pub-rail-head-kicker">Viewing this site as of</p>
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
      .split(',')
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

  const formatFacetGroupLabel = (rawKey: string): string => {
    const MAP: Record<string, string> = {
      team_size: 'Team size',
      database: 'Database',
      role: 'Role',
      domain: 'Domain',
      timeframe: 'Timeframe',
      stack: 'Stack',
      scale: 'Scale',
      region: 'Region',
      language: 'Language',
      outcome: 'Outcome',
    };
    const k = String(rawKey || '').trim().toLowerCase();
    if (MAP[k]) return MAP[k];
    const spaced = k.replace(/[_-]+/g, ' ').trim();
    return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : 'Detail';
  };
  const groupedFacets = splitFacetValues(effectiveEntry?.facets ?? []);
  const hasFacets = groupedFacets.length > 0 && hasPublishedEntries;
  const narrowingPopoverHtml = hasFacets
    ? `<div id="pub-narrow-popover" class="pub-narrow-popover" role="dialog" aria-label="${escapeHtml(chatCopy.narrowPopoverTitle)}" hidden>
        ${groupedFacets
          .map(
            (group) => `<fieldset class="pub-narrow-group">
          <legend class="pub-narrow-key">${escapeHtml(formatFacetGroupLabel(group.key))}</legend>
          ${group.values
            .map(
              (val, idx) => `<label class="pub-narrow-choice"><input type="checkbox" class="pub-narrow-checkbox" data-facet-key="${escapeHtml(group.key)}" data-facet-value="${escapeHtml(val)}" id="pub-narrow-${escapeHtml(group.key.replace(/[^a-z0-9]/gi, '_'))}-${idx}" /><span>${escapeHtml(val)}</span></label>`
            )
            .join('\n          ')}
        </fieldset>`
          )
          .join('\n        ')}
      </div>`
    : '';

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
          <button type="button" id="pub-ask-new-conv" class="pub-text-btn" hidden>${escapeHtml(chatCopy.newConversation)}</button>
          <button type="button" id="pub-ask-change-date" class="visually-hidden">Change</button>
        </div>
        ${scopeControlHtml}
      </div>
      <div id="pub-ask-thread" data-c="ChatThread" role="log" aria-live="polite" aria-label="Conversation" class="pub-chat-thread">
        ${initialThreadHtml}
      </div>
      <div id="pub-ask-composer-wrap" data-c="Composer" class="pub-composer-wrap">
        <div id="pub-narrow-echo" class="pub-narrow-echo" hidden>
          <span id="pub-narrow-echo-text" class="pub-narrow-echo-text"></span>
          <button type="button" id="pub-narrow-clear" class="pub-text-btn">${escapeHtml(chatCopy.narrowClear)}</button>
        </div>
        ${narrowingPopoverHtml}
        <form id="pub-ask-panel-form" action="/" method="get" class="pub-composer">
          <input type="hidden" name="ask" value="1" />
          <div id="pub-composer-toolbar" class="pub-composer-toolbar"${hasFacets ? '' : ' hidden'}>
            ${hasFacets ? `<button type="button" id="pub-narrow-toggle" class="pub-text-btn" aria-expanded="false" aria-controls="pub-narrow-popover">${escapeHtml(chatCopy.narrowLabel)}</button>` : ''}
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
  var frame = document.getElementById('pub-frame');
  var siteHeader = document.querySelector('.pub-header');
  var mainEl = document.getElementById('main-content');
  var timeRail = document.getElementById('pub-time-rail');
  var timeContent = document.getElementById('pub-time-rail-content');
  var askPanel = document.getElementById('pub-ask-panel');
  var askContent = document.getElementById('pub-ask-panel-content');
  var scrim = document.getElementById('pub-panel-scrim');
  var timeTrigger = document.getElementById('pub-timeline-trigger');
  var askTrigger = document.getElementById('pub-ask-trigger');
  var menuBtn = document.getElementById('pub-menu-btn');
  var menuSheet = document.getElementById('pub-menu-sheet');
  var menuTimelineBtn = document.getElementById('pub-menu-timeline-btn');
  var menuAskBtn = document.getElementById('pub-menu-ask-btn');
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
  var SPINNER_SVG = '<svg class="pub-btn-spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';

  var state = { timeline: false, ask: false, menu: false };
  var openStack = [];
  var panelOpeners = { timeline: null, ask: null };
  var menuOpener = null;

  function isOverlayViewport() { return window.innerWidth < 1024; }
  function isSinglePushViewport() { return window.innerWidth >= 1024 && window.innerWidth < 1280; }

  function getFocusable(root) {
    if (!root) return [];
    return Array.prototype.slice.call(root.querySelectorAll(FOCUSABLE)).filter(function(el) {
      return !el.hasAttribute('hidden') && el.offsetParent !== null;
    });
  }

  function pushStack(which) {
    openStack = openStack.filter(function(k) { return k !== which; });
    openStack.push(which);
  }
  function removeStack(which) {
    openStack = openStack.filter(function(k) { return k !== which; });
  }

  function syncHeaderScroll() {
    if (!siteHeader) return;
    if (window.scrollY > 0) siteHeader.setAttribute('data-scrolled', 'true');
    else siteHeader.removeAttribute('data-scrolled');
  }
  syncHeaderScroll();
  window.addEventListener('scroll', syncHeaderScroll, { passive: true });

  function captureReadingAnchor() {
    if (isOverlayViewport() || !mainEl) return null;
    var headerBottom = siteHeader ? siteHeader.getBoundingClientRect().bottom : 0;
    var candidates = mainEl.querySelectorAll('h1, h2, h3, p, li, section, article, figure');
    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      var rect = el.getBoundingClientRect();
      if (rect.height > 0 && rect.bottom > headerBottom + 4 && rect.top >= headerBottom - 40) {
        return { el: el, top: rect.top };
      }
    }
    return null;
  }

  function restoreReadingAnchor(anchor) {
    if (!anchor || !anchor.el || isOverlayViewport()) return;
    function compensate() {
      var afterTop = anchor.el.getBoundingClientRect().top;
      var delta = afterTop - anchor.top;
      if (Math.abs(delta) > 0.5) {
        window.scrollBy(0, delta);
      }
    }
    if (frame) { void frame.offsetHeight; }
    compensate();
    window.requestAnimationFrame(compensate);
    setTimeout(compensate, 180);
  }

  function syncOverlayAttrs() {
    var overlay = isOverlayViewport();
    if (timeRail) {
      if (overlay && state.timeline) {
        timeRail.setAttribute('role', 'dialog');
        timeRail.setAttribute('aria-modal', 'true');
      } else {
        timeRail.removeAttribute('role');
        timeRail.removeAttribute('aria-modal');
      }
    }
    if (askPanel) {
      if (overlay && state.ask) {
        askPanel.setAttribute('role', 'dialog');
        askPanel.setAttribute('aria-modal', 'true');
      } else {
        askPanel.removeAttribute('role');
        askPanel.removeAttribute('aria-modal');
      }
    }
    var lockScroll = overlay && (state.timeline || state.ask || state.menu);
    document.documentElement.classList.toggle('pub-scroll-lock', lockScroll);
  }

  function scrollSelectedStrataIntoView() {
    if (!timeContent || !state.timeline) return;
    var viewing = timeContent.querySelector('[data-viewing="true"]');
    if (viewing && typeof viewing.scrollIntoView === 'function') {
      try { viewing.scrollIntoView({ block: 'nearest' }); } catch (_) {}
    }
  }

  function syncUI() {
    if (isSinglePushViewport() && state.timeline && state.ask) {
      var oldest = openStack[0] === 'ask' ? 'ask' : 'timeline';
      state[oldest] = false;
      removeStack(oldest);
    }
    if (frame) {
      frame.setAttribute('data-timeline-open', state.timeline ? 'true' : 'false');
      frame.setAttribute('data-ask-open', state.ask ? 'true' : 'false');
    }
    if (timeRail) {
      timeRail.setAttribute('data-open', state.timeline ? 'true' : 'false');
      if (timeContent) {
        timeContent.inert = !state.timeline;
      }
    }
    if (askPanel) {
      askPanel.setAttribute('data-open', state.ask ? 'true' : 'false');
      if (askContent) {
        askContent.inert = !state.ask;
      }
    }
    if (timeTrigger) timeTrigger.setAttribute('aria-expanded', state.timeline ? 'true' : 'false');
    if (askTrigger) askTrigger.setAttribute('aria-expanded', state.ask ? 'true' : 'false');
    if (scrim) {
      var showScrim = isOverlayViewport() && (state.timeline || state.ask);
      if (showScrim) scrim.removeAttribute('hidden');
      else scrim.setAttribute('hidden', '');
    }
    if (menuSheet && menuBtn) {
      if (state.menu) menuSheet.removeAttribute('hidden');
      else menuSheet.setAttribute('hidden', '');
      menuBtn.setAttribute('aria-expanded', state.menu ? 'true' : 'false');
    }
    syncOverlayAttrs();
  }

  function openPanel(which, trigger) {
    var anchor = captureReadingAnchor();
    panelOpeners[which] = trigger || document.activeElement;
    state.menu = false;
    if (isSinglePushViewport() || isOverlayViewport()) {
      var other = which === 'timeline' ? 'ask' : 'timeline';
      state[other] = false;
      removeStack(other);
    }
    state[which] = true;
    pushStack(which);
    syncUI();
    restoreReadingAnchor(anchor);
    if (which === 'timeline') scrollSelectedStrataIntoView();
    var targetPanel = which === 'timeline' ? timeRail : askPanel;
    if (isOverlayViewport() && targetPanel) {
      var focusables = getFocusable(targetPanel);
      if (focusables.length) focusables[0].focus();
    }
  }

  function closePanel(which, restoreFocus) {
    var anchor = captureReadingAnchor();
    state[which] = false;
    removeStack(which);
    syncUI();
    restoreReadingAnchor(anchor);
    if (restoreFocus) {
      var fallback = isOverlayViewport() ? menuBtn : (which === 'timeline' ? timeTrigger : askTrigger);
      var opener = panelOpeners[which];
      var target = (opener && opener.offsetParent !== null) ? opener : fallback;
      if (target && typeof target.focus === 'function') target.focus();
      panelOpeners[which] = null;
    }
  }

  function togglePanel(which, trigger) {
    if (state[which]) closePanel(which, true);
    else openPanel(which, trigger);
  }

  function openMenu() {
    menuOpener = menuBtn;
    state.timeline = false;
    state.ask = false;
    openStack = [];
    state.menu = true;
    syncUI();
    var focusables = getFocusable(menuSheet);
    if (focusables.length) focusables[0].focus();
  }

  function closeMenu(restoreFocus) {
    state.menu = false;
    syncUI();
    if (restoreFocus && menuOpener && typeof menuOpener.focus === 'function') menuOpener.focus();
    menuOpener = null;
  }

  if (timeTrigger) {
    timeTrigger.addEventListener('click', function(e) {
      e.preventDefault();
      togglePanel('timeline', timeTrigger);
    });
  }
  if (askTrigger) {
    askTrigger.addEventListener('click', function(e) {
      e.preventDefault();
      togglePanel('ask', askTrigger);
    });
  }
  if (menuBtn) {
    menuBtn.addEventListener('click', function() {
      if (state.menu) closeMenu(true);
      else openMenu();
    });
  }
  if (menuTimelineBtn) {
    menuTimelineBtn.addEventListener('click', function() {
      openPanel('timeline', menuBtn);
    });
  }
  if (menuAskBtn) {
    menuAskBtn.addEventListener('click', function() {
      openPanel('ask', menuBtn);
    });
  }
  if (scrim) {
    scrim.addEventListener('click', function() {
      if (openStack.length > 0) closePanel(openStack[openStack.length - 1], true);
      else if (state.ask) closePanel('ask', true);
      else if (state.timeline) closePanel('timeline', true);
    });
  }
  document.querySelectorAll('[data-menu-close]').forEach(function(el) {
    el.addEventListener('click', function() { closeMenu(true); });
  });

  // Vertical strata keyboard navigation (V99: Up/Down, Home=Now, End=oldest, Enter applies)
  if (timeRail) {
    var strataLinks = Array.prototype.slice.call(timeRail.querySelectorAll('[data-strata-focusable="true"]'));
    strataLinks.forEach(function(link, idx) {
      link.addEventListener('keydown', function(e) {
        var targetIdx = -1;
        if (e.key === 'ArrowDown') targetIdx = Math.min(strataLinks.length - 1, idx + 1);
        else if (e.key === 'ArrowUp') targetIdx = Math.max(0, idx - 1);
        else if (e.key === 'Home') targetIdx = 0;
        else if (e.key === 'End') targetIdx = strataLinks.length - 1;
        else if (e.key === 'Enter') {
          e.preventDefault();
          link.click();
          return;
        }
        if (targetIdx !== -1 && targetIdx !== idx) {
          e.preventDefault();
          strataLinks[targetIdx].focus();
        }
      });
    });
  }

  // Ask panel interactions (WP-19.1e V126-V130): chat thread, narrowing popover, dividers, states, sessionStorage
  var ASK_STORAGE_KEY = 'lp_pub_ask_thread_v1';
  var MAX_TURNS = 10;
  var MAX_CHARS = 500;
  var COUNTER_THRESHOLD = 400;
  var hasPublishedEntries = !askPanel || askPanel.getAttribute('data-has-entries') !== 'false';
  var askChangeDateBtn = document.getElementById('pub-ask-change-date');
  if (askChangeDateBtn) {
    askChangeDateBtn.addEventListener('click', function() {
      openPanel('timeline', askChangeDateBtn);
    });
  }
  var askDateBadgeBtn = document.getElementById('pub-ask-date-badge');
  if (askDateBadgeBtn) {
    askDateBadgeBtn.addEventListener('click', function() {
      openPanel('timeline', askDateBadgeBtn);
    });
  }

  var askScopeBtns = askPanel ? Array.prototype.slice.call(askPanel.querySelectorAll('.pub-ask-scope-btn')) : [];
  var askInput = document.getElementById('pub-ask-panel-q');
  var askForm = document.getElementById('pub-ask-panel-form');
  var askSubmit = document.getElementById('pub-ask-panel-submit');
  var askSendReason = document.getElementById('pub-ask-send-reason');
  var askThread = document.getElementById('pub-ask-thread');
  var askNewConvBtn = document.getElementById('pub-ask-new-conv');
  var askCharCount = document.getElementById('pub-ask-char-count');
  var composerToolbar = document.getElementById('pub-composer-toolbar');
  var narrowToggle = document.getElementById('pub-narrow-toggle');
  var narrowPopover = document.getElementById('pub-narrow-popover');
  var narrowEcho = document.getElementById('pub-narrow-echo');
  var narrowEchoText = document.getElementById('pub-narrow-echo-text');
  var narrowClear = document.getElementById('pub-narrow-clear');
  var narrowCheckboxes = askPanel ? Array.prototype.slice.call(askPanel.querySelectorAll('.pub-narrow-checkbox')) : [];

  var askBusy = false;
  var threadItems = [];
  var visitorTurnCount = 0;
  var lastContextScope = askPanel ? (askPanel.getAttribute('data-active-scope') || 'everything') : 'everything';
  var lastContextAsOf = askPanel ? (askPanel.getAttribute('data-asof-display') || 'Today') : 'Today';

  function updateSendAvailability() {
    if (!askSubmit || !askInput) return;
    var val = askInput.value || '';
    var len = val.length;
    if (askCharCount) {
      if (len >= COUNTER_THRESHOLD) {
        askCharCount.textContent = len + ' / ' + MAX_CHARS;
        askCharCount.removeAttribute('hidden');
        if (composerToolbar) composerToolbar.removeAttribute('hidden');
      } else {
        askCharCount.setAttribute('hidden', '');
        if (composerToolbar && (!narrowToggle || narrowToggle.hasAttribute('hidden'))) {
          composerToolbar.setAttribute('hidden', '');
        }
      }
    }
    // Auto-grow rows fallback (1..6) alongside CSS field-sizing: content
    var lineCount = val.split('\\n').length;
    var approxWrapped = Math.ceil(Math.max(1, val.length) / 28);
    var targetRows = Math.min(6, Math.max(1, lineCount, approxWrapped));
    askInput.setAttribute('rows', String(targetRows));

    var reason = '';
    if (!hasPublishedEntries) {
      reason = 'Questions open once entries are published.';
    } else if (visitorTurnCount >= MAX_TURNS) {
      reason = 'Conversation reached the 10-turn limit. Start a new conversation to continue.';
    } else if (askBusy) {
      reason = 'Waiting for the current answer.';
    } else if (!val.trim()) {
      reason = 'Type a question to send.';
    }
    if (reason) {
      askSubmit.setAttribute('aria-disabled', 'true');
      if (askSendReason) askSendReason.textContent = reason;
    } else {
      askSubmit.removeAttribute('aria-disabled');
      if (askSendReason) askSendReason.textContent = '';
    }
  }

  function saveThread() {
    try {
      sessionStorage.setItem(ASK_STORAGE_KEY, JSON.stringify({
        items: threadItems,
        lastScope: lastContextScope,
        lastAsOf: lastContextAsOf
      }));
    } catch (_) {}
  }

  function scrollThreadToBottom() {
    if (askThread) askThread.scrollTop = askThread.scrollHeight;
  }

  function renderThreadItemNode(item) {
    if (item.kind === 'divider') {
      var div = document.createElement('div');
      div.className = 'pub-chat-divider';
      div.setAttribute('role', 'separator');
      div.textContent = item.text;
      return div;
    }
    var art = document.createElement('div');
    art.setAttribute('data-c', 'ChatMessage');
    art.setAttribute('data-role', item.role);
    if (item.state) art.setAttribute('data-state', item.state);
    art.className = 'pub-chat-msg ' + (item.role === 'visitor' ? 'pub-chat-msg-visitor' : 'pub-chat-msg-system');
    if (item.state === 'pending') {
      art.setAttribute('aria-busy', 'true');
      var row = document.createElement('div');
      row.className = 'pub-chat-msg-pending-row';
      row.innerHTML = SPINNER_SVG;
      var sp = document.createElement('span');
      sp.textContent = item.text || 'Checking published entries...';
      row.appendChild(sp);
      art.appendChild(row);
      return art;
    }
    if (item.role === 'system' && item.asOf && item.asOf !== 'Today') {
      var meta = document.createElement('div');
      meta.className = 'pub-chat-msg-meta';
      meta.textContent = 'As of ' + item.asOf;
      art.appendChild(meta);
    }
    var p = document.createElement('p');
    p.className = item.role === 'visitor' ? 'pub-m-0' : 'pub-chat-msg-prose';
    p.textContent = item.text || '';
    art.appendChild(p);
    if (item.disclosure) {
      var disc = document.createElement('p');
      disc.className = 'pub-chat-disclosure';
      disc.textContent = item.disclosure;
      art.appendChild(disc);
    }
    if (Array.isArray(item.citations) && item.citations.length > 0) {
      var wrap = document.createElement('div');
      wrap.className = 'pub-chat-sources-wrap';
      var lbl = document.createElement('span');
      lbl.className = 'pub-panel-label';
      lbl.textContent = 'Sources';
      wrap.appendChild(lbl);
      var ul = document.createElement('ul');
      ul.className = 'pub-chat-sources';
      item.citations.forEach(function(cit) {
        var li = document.createElement('li');
        var a = document.createElement('a');
        a.className = 'pub-chat-source-link';
        a.setAttribute('href', cit.href || ('/work/' + encodeURIComponent(cit.slug || '')));
        var dateStr = cit.date || cit.published_at || '';
        a.textContent = dateStr ? ((cit.title || cit.slug || 'Source') + ' · ' + dateStr) : (cit.title || cit.slug || 'Source');
        li.appendChild(a);
        ul.appendChild(li);
      });
      wrap.appendChild(ul);
      art.appendChild(wrap);
    }
    if (item.state === 'no-answer') {
      var actions = document.createElement('div');
      actions.className = 'pub-chat-msg-actions';
      var book = document.createElement('a');
      book.className = 'btn btn-secondary pub-chat-book-btn';
      book.setAttribute('href', item.bookingUrl || ('/book?q=' + encodeURIComponent(item.query || '')));
      book.textContent = 'Book a conversation';
      actions.appendChild(book);
      art.appendChild(actions);
    }
    if (item.state === 'error') {
      var errActions = document.createElement('div');
      errActions.className = 'pub-chat-msg-actions';
      var retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'pub-text-btn pub-chat-retry-btn';
      retryBtn.textContent = 'Retry';
      retryBtn.addEventListener('click', function() {
        if (item.query) sendQuestion(item.query);
      });
      errActions.appendChild(retryBtn);
      art.appendChild(errActions);
    }
    return art;
  }

  function renderThread() {
    if (!askThread || !hasPublishedEntries) return;
    askThread.innerHTML = '';
    visitorTurnCount = 0;
    if (threadItems.length === 0) {
      if (askNewConvBtn) askNewConvBtn.setAttribute('hidden', '');
    } else {
      threadItems.forEach(function(item) {
        if (item.kind === 'message' && item.role === 'visitor') visitorTurnCount++;
        askThread.appendChild(renderThreadItemNode(item));
      });
      if (askNewConvBtn) askNewConvBtn.removeAttribute('hidden');
    }
    updateSendAvailability();
    scrollThreadToBottom();
  }

  function appendDividerIfNeeded(text) {
    if (visitorTurnCount === 0) return;
    var last = threadItems[threadItems.length - 1];
    if (last && last.kind === 'divider' && last.text === text) return;
    threadItems.push({ kind: 'divider', text: text });
    saveThread();
    renderThread();
  }

  // Restore sessionStorage thread (V130) + append as-of divider if date changed mid-thread (V128)
  if (hasPublishedEntries) {
    try {
      var savedRaw = sessionStorage.getItem(ASK_STORAGE_KEY);
      if (savedRaw) {
        var parsed = JSON.parse(savedRaw);
        if (parsed && Array.isArray(parsed.items)) {
          threadItems = parsed.items.filter(function(it) { return it && it.state !== 'pending'; });
          var currentAsOf = askPanel ? (askPanel.getAttribute('data-asof-display') || 'Today') : 'Today';
          var prevAsOf = parsed.lastAsOf || 'Today';
          var hasUserTurns = threadItems.some(function(it) { return it.kind === 'message' && it.role === 'visitor'; });
          if (hasUserTurns && prevAsOf !== currentAsOf) {
            threadItems.push({ kind: 'divider', text: 'Now answering as of ' + currentAsOf });
          }
          lastContextAsOf = currentAsOf;
          renderThread();
        }
      }
    } catch (_) {}
  }

  if (askNewConvBtn) {
    askNewConvBtn.addEventListener('click', function() {
      threadItems = [];
      visitorTurnCount = 0;
      try { sessionStorage.removeItem(ASK_STORAGE_KEY); } catch (_) {}
      renderThread();
    });
  }

  function syncNarrowingUI() {
    var selectedValues = [];
    narrowCheckboxes.forEach(function(cb) {
      if (cb.checked) selectedValues.push(cb.getAttribute('data-facet-value') || '');
    });
    if (narrowToggle) {
      narrowToggle.textContent = selectedValues.length > 0 ? ('Narrow · ' + selectedValues.length) : 'Narrow';
    }
    if (narrowEcho && narrowEchoText) {
      if (selectedValues.length > 0) {
        narrowEchoText.textContent = 'Narrowed to ' + selectedValues.join(', ');
        narrowEcho.removeAttribute('hidden');
      } else {
        narrowEchoText.textContent = '';
        narrowEcho.setAttribute('hidden', '');
      }
    }
  }

  if (narrowToggle && narrowPopover) {
    narrowToggle.addEventListener('click', function() {
      var isOpen = !narrowPopover.hasAttribute('hidden');
      if (isOpen) {
        narrowPopover.setAttribute('hidden', '');
        narrowToggle.setAttribute('aria-expanded', 'false');
      } else {
        narrowPopover.removeAttribute('hidden');
        narrowToggle.setAttribute('aria-expanded', 'true');
      }
    });
  }
  narrowCheckboxes.forEach(function(cb) {
    cb.addEventListener('change', syncNarrowingUI);
  });
  if (narrowClear) {
    narrowClear.addEventListener('click', function() {
      narrowCheckboxes.forEach(function(cb) { cb.checked = false; });
      syncNarrowingUI();
    });
  }

  askScopeBtns.forEach(function(btn) {
    btn.addEventListener('click', function() {
      var val = btn.getAttribute('data-scope-value') || 'everything';
      if (askPanel) askPanel.setAttribute('data-active-scope', val);
      askScopeBtns.forEach(function(b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      if (askInput && hasPublishedEntries) {
        askInput.setAttribute('placeholder', val === 'entry' ? 'Ask about this entry...' : 'Ask about this portfolio...');
      }
      if (narrowToggle) {
        if (val === 'everything') {
          narrowToggle.setAttribute('hidden', '');
          if (narrowPopover) { narrowPopover.setAttribute('hidden', ''); narrowToggle.setAttribute('aria-expanded', 'false'); }
          if (narrowEcho) narrowEcho.setAttribute('hidden', '');
        } else {
          narrowToggle.removeAttribute('hidden');
          if (composerToolbar) composerToolbar.removeAttribute('hidden');
          syncNarrowingUI();
        }
      }
      if (val !== lastContextScope) {
        lastContextScope = val;
        appendDividerIfNeeded(val === 'entry' ? 'Now about this entry' : 'Now about everything');
      }
    });
  });

  document.querySelectorAll('[data-pub-open-ask]').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var targetScope = btn.getAttribute('data-pub-open-ask');
      if (targetScope === 'entry') {
        var entryScopeBtn = document.getElementById('pub-ask-scope-entry');
        if (entryScopeBtn) entryScopeBtn.click();
      }
      openPanel('ask', btn);
      if (askInput && !askInput.disabled) {
        try { askInput.focus({ preventScroll: true }); } catch (e) {}
        setTimeout(function() {
          if (askInput && !askInput.disabled) {
            try { askInput.focus({ preventScroll: true }); } catch (e) {}
          }
        }, 50);
      }
    });
  });

  function formatRetryWait(seconds) {
    var s = Number(seconds);
    if (!Number.isFinite(s) || s <= 0) return 'a minute';
    if (s < 60) return Math.ceil(s) + ' seconds';
    var mins = Math.ceil(s / 60);
    if (mins < 2) return '1 minute';
    return mins + ' minutes';
  }

  async function sendQuestion(q) {
    if (!hasPublishedEntries || askBusy || visitorTurnCount >= MAX_TURNS) return;
    var trimmed = String(q || '').trim();
    if (!trimmed) return;
    askBusy = true;
    var activeScope = askPanel ? (askPanel.getAttribute('data-active-scope') || 'everything') : 'everything';
    var scopeSlug = activeScope === 'entry' && askPanel ? askPanel.getAttribute('data-scope-slug') : null;
    var asOfRaw = (new URLSearchParams(window.location.search)).get('as_of') || undefined;
    var asOfDate = asOfRaw && asOfRaw.indexOf('T') !== -1 ? asOfRaw : (asOfRaw ? asOfRaw + 'T23:59:59Z' : undefined);
    var currentAsOfDisplay = askPanel ? (askPanel.getAttribute('data-asof-display') || 'Today') : 'Today';

    var selectedFacets = {};
    if (activeScope === 'entry') {
      narrowCheckboxes.forEach(function(cb) {
        if (cb.checked) {
          var k = cb.getAttribute('data-facet-key');
          var v = cb.getAttribute('data-facet-value');
          if (k && v) {
            if (!selectedFacets[k]) selectedFacets[k] = [];
            selectedFacets[k].push(v);
          }
        }
      });
    }

    threadItems.push({ kind: 'message', role: 'visitor', text: trimmed });
    var pendingItem = { kind: 'message', role: 'system', state: 'pending', text: 'Checking published entries...' };
    threadItems.push(pendingItem);
    renderThread();

    try {
      var res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          scope_entry_slug: scopeSlug || undefined,
          as_of_date: asOfDate,
          facets: selectedFacets
        })
      });
      var data = await res.json().catch(function() { return {}; });
      threadItems = threadItems.filter(function(it) { return it !== pendingItem; });

      if (res.status === 429) {
        var retryHeader = res.headers.get('Retry-After');
        var waitSec = retryHeader ? Number(retryHeader) : Number(data.retryAfterSeconds || data.retry_after || 60);
        threadItems.push({
          kind: 'message',
          role: 'system',
          state: 'rate-limited',
          asOf: currentAsOfDisplay,
          text: 'Too many questions right now. Try again in ' + formatRetryWait(waitSec) + '.'
        });
      } else if (res.status === 503 && (data.code === 'resting' || data.status === 'resting' || data.tier === 'resting' || /resting/i.test(String(data.message || data.error || '')))) {
        threadItems.push({
          kind: 'message',
          role: 'system',
          state: 'resting',
          asOf: currentAsOfDisplay,
          text: 'The assistant is resting right now. Try again shortly.'
        });
      } else if (!res.ok) {
        threadItems.push({
          kind: 'message',
          role: 'system',
          state: 'error',
          asOf: currentAsOfDisplay,
          query: trimmed,
          text: "Couldn't reach the assistant right now."
        });
      } else {
        var citations = Array.isArray(data.citations) ? data.citations : [];
        var isNoAnswer = data.tier === 'abstention' || data.tier === 'handoff' || data.tier === 'disabled' || data.tier === 'no_evidence' || (citations.length === 0 && !data.answer);
        threadItems.push({
          kind: 'message',
          role: 'system',
          state: isNoAnswer ? 'no-answer' : 'answered',
          asOf: currentAsOfDisplay,
          query: trimmed,
          text: data.answer || data.message || "That isn't covered in the published entries yet.",
          disclosure: data.provider_disclosure || data.aiDisclosure || '',
          citations: citations,
          bookingUrl: data.bookingUrl || ('/book?q=' + encodeURIComponent(trimmed))
        });
      }
      if (visitorTurnCount >= MAX_TURNS) {
        threadItems.push({ kind: 'divider', text: 'Conversation reached the 10-turn limit. Start a new conversation to continue.' });
      }
      lastContextAsOf = currentAsOfDisplay;
      saveThread();
    } catch (_) {
      threadItems = threadItems.filter(function(it) { return it !== pendingItem; });
      threadItems.push({
        kind: 'message',
        role: 'system',
        state: 'error',
        asOf: currentAsOfDisplay,
        query: trimmed,
        text: "Couldn't reach the assistant right now."
      });
      saveThread();
    } finally {
      askBusy = false;
      renderThread();
    }
  }

  if (askInput) {
    askInput.addEventListener('input', updateSendAvailability);
    askInput.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        if (askSubmit && askSubmit.getAttribute('aria-disabled') !== 'true') {
          var qVal = askInput.value.trim();
          askInput.value = '';
          updateSendAvailability();
          sendQuestion(qVal);
        }
      }
    });
  }

  if (askForm && askInput) {
    askForm.addEventListener('submit', function(e) {
      e.preventDefault();
      if (askSubmit && askSubmit.getAttribute('aria-disabled') === 'true') return;
      var qVal = askInput.value.trim();
      if (!qVal) return;
      askInput.value = '';
      updateSendAvailability();
      sendQuestion(qVal);
    });
  }
  updateSendAvailability();

  // Esc LIFO (V101) + Overlay Tab focus trap
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
      if (state.menu) { e.preventDefault(); closeMenu(true); return; }
      if (openStack.length > 0) {
        e.preventDefault();
        var topPanel = openStack[openStack.length - 1];
        closePanel(topPanel, true);
        return;
      }
    }
    if (e.key === 'Tab') {
      var activeOverlay = state.menu ? menuSheet : (isOverlayViewport() ? (state.ask ? askPanel : (state.timeline ? timeRail : null)) : null);
      if (!activeOverlay) return;
      var focusables = getFocusable(activeOverlay);
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  window.addEventListener('resize', syncUI);

  // Sync URL params (?timeline=1, ?ask=1, ?q=...) without initial transition flash
  try {
    var params = new URLSearchParams(window.location.search);
    var qParam = params.get('q');
    if (qParam && askInput) {
      askInput.value = qParam;
    }
    if (params.get('timeline') === '1') {
      state.timeline = true;
      pushStack('timeline');
    }
    if (params.get('ask') === '1') {
      if (isSinglePushViewport() || isOverlayViewport()) {
        state.timeline = false;
        removeStack('timeline');
      }
      state.ask = true;
      pushStack('ask');
    }
    syncUI();
    if (state.timeline) scrollSelectedStrataIntoView();
  } catch (_) {}

  window.requestAnimationFrame(function() {
    if (frame) frame.setAttribute('data-frame-ready', 'true');
  });
})();
`;
