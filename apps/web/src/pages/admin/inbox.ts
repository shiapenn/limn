import { formatAdminDate } from '@limn/ui-core';
import { escapeHtml } from '../../lib/html.js';
import { renderAdminShell, renderPageTemplate } from '../../layouts/admin-shell.js';
import { ADMIN_API_CLIENT_SCRIPT } from '../../lib/admin-api-client.js';
import { renderActionBar, renderItem, renderList, renderSectionHeader, renderStatusDot, renderText } from '../../primitives/index.js';
import { renderEmptyState, renderStatusLine } from '../../components/index.js';
import { INBOX_STRINGS } from '../../strings/admin/inbox.js';

function getDueBadge(item: any): { label: string; tone: 'neutral' | 'ok' | 'warn' | 'danger' } {
  const status = String(item.status || 'pending');
  if (status === 'approved') return { label: INBOX_STRINGS.inbox.dueLabels.replied, tone: 'ok' };
  if (status === 'rejected') return { label: INBOX_STRINGS.inbox.dueLabels.declined, tone: 'neutral' };
  const createdMs = item.created_at ? Date.parse(String(item.created_at)) : NaN;
  if (Number.isFinite(createdMs)) {
    const ageHours = (Date.now() - createdMs) / 3_600_000;
    if (ageHours >= 48) return { label: INBOX_STRINGS.inbox.dueLabels.overdue, tone: 'danger' };
    if (ageHours >= 12) return { label: INBOX_STRINGS.inbox.dueLabels.dueSoon, tone: 'warn' };
  }
  return { label: INBOX_STRINGS.inbox.dueLabels.pending, tone: 'warn' };
}

export async function renderAdminInboxPage(
  clientOrRepo: any,
  options: { status?: string; selectedId?: string; siteName?: string; answeringEnabled?: boolean; nonce?: string } = {}
): Promise<string> {
  const activeStatus = options.status === 'approved' || options.status === 'rejected' ? options.status : 'pending';
  let items: any[] = [];
  try {
    if (clientOrRepo?.inbox?.list) {
      items = (await clientOrRepo.inbox.list(activeStatus))?.escalations ?? [];
    } else if (clientOrRepo?.getEscalations) {
      items = (await clientOrRepo.getEscalations(activeStatus)) ?? [];
    }
  } catch { items = []; }

  items = [...items].sort((a, b) => {
    const ta = Date.parse(String(a.created_at || a.at || a.asked_at || a.updated_at || '')) || 0;
    const tb = Date.parse(String(b.created_at || b.at || b.asked_at || b.updated_at || '')) || 0;
    if (tb !== ta) return tb - ta;
    return String(b.question || '').localeCompare(String(a.question || ''));
  });

  let selectedItem: any = options.selectedId ? items.find((e) => String(e.id) === String(options.selectedId)) : null;
  if (options.selectedId && !selectedItem && clientOrRepo?.getEscalations) {
    const all = (await clientOrRepo.getEscalations()) ?? [];
    selectedItem = all.find((e: any) => String(e.id) === String(options.selectedId)) ?? null;
  }

  const tabsHtml = selectedItem
    ? undefined
    : `<div data-c="Tabs" data-rel="tabs" class="lp-tabs" role="tablist" aria-label="Inbox status filters">
        <a id="inbox-filter-pending" href="/admin/inbox?status=pending" role="tab" aria-selected="${activeStatus === 'pending' ? 'true' : 'false'}" class="lp-tab${activeStatus === 'pending' ? ' lp-tab-active' : ''}">${escapeHtml(INBOX_STRINGS.inbox.filters.pending)}</a>
        <a id="inbox-filter-approved" href="/admin/inbox?status=approved" role="tab" aria-selected="${activeStatus === 'approved' ? 'true' : 'false'}" class="lp-tab${activeStatus === 'approved' ? ' lp-tab-active' : ''}">${escapeHtml(INBOX_STRINGS.inbox.filters.approved)}</a>
        <a id="inbox-filter-rejected" href="/admin/inbox?status=rejected" role="tab" aria-selected="${activeStatus === 'rejected' ? 'true' : 'false'}" class="lp-tab${activeStatus === 'rejected' ? ' lp-tab-active' : ''}">${escapeHtml(INBOX_STRINGS.inbox.filters.rejected)}</a>
      </div>`;

  const listHtml = items.length > 0
    ? renderList({
        id: 'inbox-list',
        variant: 'interactive',
        itemsHtml: items
          .map((item) => {
            const id = String(item.id);
            const due = getDueBadge(item);
            const rawDate = item.created_at || item.at || item.asked_at || item.updated_at;
            const dateLabel = rawDate ? formatAdminDate(rawDate) : '';
            return renderItem({
              href: `/admin/inbox/${encodeURIComponent(id)}`,
              title: String(item.question || 'Untitled question'),
              titleVariant: 'content',
              meta: dateLabel ? `Received ${dateLabel}` : undefined,
              showChevron: true,
              attributes: `data-inbox-row="${escapeHtml(id)}"`,
            });
          })
          .join(''),
      })
    : renderEmptyState({ id: 'inbox-empty', headingTag: 'h2', title: INBOX_STRINGS.inbox.emptyTitle, body: INBOX_STRINGS.inbox.emptyBody, className: 'lp-gap-related' });

  const detailHtml = selectedItem
    ? `<section id="inbox-detail-card" class="lp-stack lp-gap-group" data-escalation-id="${escapeHtml(String(selectedItem.id))}">
        <div>${renderStatusDot({ label: getDueBadge(selectedItem).label, tone: getDueBadge(selectedItem).tone === 'danger' ? 'danger' : getDueBadge(selectedItem).tone === 'warn' ? 'warn' : getDueBadge(selectedItem).tone === 'ok' ? 'ok' : 'neutral' })}</div>
        ${renderSectionHeader({ title: INBOX_STRINGS.inbox.questionHeading })}
        ${renderText({ variant: 'body', text: String(selectedItem.question || '') })}
        ${selectedItem.draft ? renderText({ variant: 'caption', className: 'lp-help-text', html: `<strong>${escapeHtml(INBOX_STRINGS.inbox.draftHeading)}:</strong> ${escapeHtml(String(selectedItem.draft))}` }) : ''}
        <div data-c="Field" data-rel="field" class="lp-field">
          <label for="inbox-reply-text" class="lp-field-label">${escapeHtml(INBOX_STRINGS.inbox.replyLabel)}</label>
          <textarea id="inbox-reply-text" class="lp-input lp-textarea" rows="4" placeholder="${escapeHtml(INBOX_STRINGS.inbox.replyPlaceholder)}">${escapeHtml(String(selectedItem.final || selectedItem.draft || ''))}</textarea>
        </div>
        <div data-c="Field" data-rel="field" class="lp-field">
          <label for="inbox-decline-reason" class="lp-field-label">${escapeHtml(INBOX_STRINGS.inbox.declineLabel)}</label>
          <input data-c="Field" id="inbox-decline-reason" type="text" class="lp-input" placeholder="${escapeHtml(INBOX_STRINGS.inbox.declinePlaceholder)}" />
        </div>
        ${renderActionBar({
          level: 'page',
          primary: { id: 'inbox-btn-reply', label: INBOX_STRINGS.inbox.sendReply, variant: 'primary', size: 'sm' },
          secondary: { id: 'inbox-btn-decline', label: INBOX_STRINGS.inbox.declineButton, variant: 'secondary', size: 'sm' },
        })}
        <div id="inbox-make-rule-card" class="lp-stack lp-gap-related" hidden>
          ${renderSectionHeader({ title: INBOX_STRINGS.inbox.makeRuleTitle, headingTag: 'h3' })}
          ${renderText({ variant: 'caption', className: 'lp-help-text', text: INBOX_STRINGS.inbox.makeRuleBody })}
          <input data-c="Field" id="inbox-rule-text" type="text" class="lp-input" placeholder="${escapeHtml(INBOX_STRINGS.inbox.makeRulePlaceholder)}" value="${escapeHtml(String(selectedItem.question || ''))}" />
          ${renderActionBar({
            level: 'page',
            primary: { id: 'inbox-btn-make-rule', label: INBOX_STRINGS.inbox.makeRuleConfirm, variant: 'primary', size: 'sm' },
            textAction: { id: 'inbox-btn-dismiss-rule', label: INBOX_STRINGS.inbox.makeRuleDismiss, variant: 'quiet', size: 'sm' },
          })}
        </div>
      </section>`
    : '';

  const bodyHtml = `
    ${renderStatusLine({ id: 'inbox-status-line' })}
    ${detailHtml || listHtml}
    <script${options.nonce ? ` nonce="${escapeHtml(options.nonce)}"` : ''}>
      ${ADMIN_API_CLIENT_SCRIPT}
      (function () {
        var detail = document.getElementById('inbox-detail-card');
        if (!detail) return;
        var escId = detail.getAttribute('data-escalation-id');
        var statusEl = document.getElementById('inbox-status-line');
        var setStatus = function (msg) { if (statusEl) { statusEl.textContent = msg; } };
        var replyBtn = document.getElementById('inbox-btn-reply');
        var declineBtn = document.getElementById('inbox-btn-decline');
        var ruleCard = document.getElementById('inbox-make-rule-card');
        var makeRuleBtn = document.getElementById('inbox-btn-make-rule');
        var dismissRuleBtn = document.getElementById('inbox-btn-dismiss-rule');

        replyBtn && replyBtn.addEventListener('click', async function () {
          var text = (document.getElementById('inbox-reply-text') || {}).value || '';
          var res = await apiClient('/api/inbox/' + encodeURIComponent(escId) + '/approve', { method: 'PATCH', body: JSON.stringify({ finalReply: text }) });
          if (!res || !res.ok) { setStatus(${JSON.stringify(INBOX_STRINGS.inbox.errorStatus)}); return; }
          setStatus(${JSON.stringify(INBOX_STRINGS.inbox.repliedStatus)});
          if (ruleCard) ruleCard.hidden = false;
        });

        declineBtn && declineBtn.addEventListener('click', async function () {
          var reason = (document.getElementById('inbox-decline-reason') || {}).value || '';
          var res = await apiClient('/api/inbox/' + encodeURIComponent(escId) + '/reject', { method: 'PATCH', body: JSON.stringify({ reason: reason }) });
          if (!res || !res.ok) { setStatus(${JSON.stringify(INBOX_STRINGS.inbox.errorStatus)}); return; }
          setStatus(${JSON.stringify(INBOX_STRINGS.inbox.declinedStatus)});
          if (ruleCard) ruleCard.hidden = false;
        });

        makeRuleBtn && makeRuleBtn.addEventListener('click', async function () {
          var quote = (document.getElementById('inbox-rule-text') || {}).value || '';
          var res = await apiClient('/api/audit/scoped-constraints', {
            method: 'POST',
            body: JSON.stringify({ constraint: { guidance: quote }, source_escalation: escId, source_quote: quote }),
          });
          if (!res || !res.ok) { setStatus(${JSON.stringify(INBOX_STRINGS.inbox.errorStatus)}); return; }
          if (ruleCard) ruleCard.hidden = true;
          setStatus(${JSON.stringify(INBOX_STRINGS.inbox.ruleSavedStatus)});
        });

        dismissRuleBtn && dismissRuleBtn.addEventListener('click', function () { if (ruleCard) ruleCard.hidden = true; });
      })();
    </script>`;

  const content = renderPageTemplate({
    title: INBOX_STRINGS.inbox.title,
    description: INBOX_STRINGS.inbox.subtitle,
    archetype: selectedItem ? 'detail' : 'list',
    backHref: selectedItem ? '/admin/inbox' : undefined,
    backLabel: selectedItem ? INBOX_STRINGS.inbox.detailBack : undefined,
    tabsHtml,
    bodyHtml,
  });

  return renderAdminShell(INBOX_STRINGS.inbox.title, '/admin/inbox', content, { siteName: options.siteName, answeringEnabled: options.answeringEnabled, nonce: options.nonce });
}
