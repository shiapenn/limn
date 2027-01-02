import type { PublicFrameContext } from '../lib/public-frame-context.js';

export const ICON_CLOCK =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';

export const ICON_ASK =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>';

export const ICON_MENU =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/></svg>';

export const ICON_RSS =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/></svg>';

export const ICON_CLOSE =
  '<svg class="pub-blob-close" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6l-12 12"/></svg>';

export function renderCornerTogglesHtml(_frameCtx?: PublicFrameContext): string {
  return `<button type="button" id="pub-timeline-trigger" data-c="Toggle" class="pub-blob-btn pub-blob-btn-left pub-panel-toggle" aria-label="Toggle time rail" aria-expanded="false" aria-controls="pub-time-rail-content" title="Time rail"><span class="pub-blob-glyph">${ICON_CLOCK}</span>${ICON_CLOSE}</button>
    <button type="button" id="pub-ask-trigger" data-c="Toggle" class="pub-blob-btn pub-blob-btn-right pub-panel-toggle" aria-label="Toggle conversation panel" aria-expanded="false" aria-controls="pub-ask-panel-content" title="Ask"><span class="pub-blob-glyph">${ICON_ASK}</span>${ICON_CLOSE}</button>`;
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

export const PUBLIC_PANEL_SHELL_PRELUDE_SCRIPT = `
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
`;

export const PUBLIC_PANEL_SHELL_CONTROLLERS_SCRIPT = `
  if (frame && navMenu && typeof MutationObserver === 'function') {
    new MutationObserver(function() {
      var mo = sa(navMenu, 'data-open') === 'true';
      if (sa(frame, 'data-menu-open') !== String(mo)) sa(frame, 'data-menu-open', mo);
    }).observe(frame, { attributes: true, attributeFilter: ['data-menu-open'] });
    new MutationObserver(function() { sa(frame, 'data-menu-open', sa(navMenu, 'data-open') === 'true'); })
      .observe(navMenu, { attributes: true, attributeFilter: ['data-open'] });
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
`;

export const PUBLIC_PANEL_SHELL_EPILOGUE_SCRIPT = `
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
    var ps = new URLSearchParams(location.search), qp = ps.get('q'), qIn = $('pub-ask-panel-q');
    if (qp && qIn) qIn.value = qp;
    if (ps.get('timeline') === '1') { st.timeline = true; pushStack('timeline'); }
    if (ps.get('ask') === '1') {
      if (isSp() || isOv()) { st.timeline = false; rmStack('timeline'); }
      st.ask = true; pushStack('ask');
    }
    syncUI();
    if (st.timeline) scrollStrata();
  } catch (_) {}

  requestAnimationFrame(function() { sa(frame, 'data-frame-ready', 'true'); });
`;

export function composePublicShellInteractionScript(parts: {
  timelineScript: string;
  askScript: string;
}): string {
  return `\n(function() {${PUBLIC_PANEL_SHELL_PRELUDE_SCRIPT}${parts.timelineScript}${PUBLIC_PANEL_SHELL_CONTROLLERS_SCRIPT}${parts.askScript}${PUBLIC_PANEL_SHELL_EPILOGUE_SCRIPT}})();\n`;
}
