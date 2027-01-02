import { escapeHtml, parseAsOfDate } from '../lib/html.js';
import type { AskEntryContext, PublicFrameContext } from '../lib/public-frame-context.js';
import { formatMonthYear, STRINGS_EN } from '../strings.js';

const ICON_SEND =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 19V6m-5.5 5L12 5.5 17.5 11"/></svg>';

export function extractEntryScopeSlug(activePath: string): string | null {
  const m = /^\/(?:work|writing|build)\/([^/?#]+)/.exec(activePath);
  return m ? decodeURIComponent(m[1]) : null;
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

export const PUBLIC_ASK_PANEL_SCRIPT = `
  var SPINNER_SVG = '<svg class="pub-btn-spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';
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
`;
