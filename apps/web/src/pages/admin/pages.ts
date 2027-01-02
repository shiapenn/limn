import { loadConfig } from '@limn/config';
import { formatAdminDateTime } from '@limn/ui-core';
import { escapeHtml } from '../../lib/html.js';
import { ADMIN_API_CLIENT_SCRIPT } from '../../lib/admin-api-client.js';
import { renderAdminShell, renderPageTemplate } from '../../layouts/admin-shell.js';
import { renderActionBar, renderField, renderFormSection, renderItem, renderList } from '../../primitives/index.js';
import { renderEmptyState } from '../../components/index.js';

type AboutTabKey = 'content' | 'history';

interface AboutRevision {
  id: string;
  body_md?: string;
  about?: string;
  now?: string;
  uses?: string;
  savedAt: string;
}

function summarizeRevision(rev: AboutRevision): string {
  const parts: string[] = [];
  const aboutText = (typeof rev.about === 'string' ? rev.about : rev.body_md || '').trim();
  const nowText = (typeof rev.now === 'string' ? rev.now : '').trim();
  const usesText = (typeof rev.uses === 'string' ? rev.uses : '').trim();
  if (aboutText) parts.push(`About: ${aboutText.slice(0, 80)}`);
  if (nowText) parts.push(`Now: ${nowText.slice(0, 60)}`);
  if (usesText) parts.push(`Uses: ${usesText.slice(0, 60)}`);
  const combined = parts.join(' · ');
  return combined.length > 180 ? `${combined.slice(0, 177)}…` : combined;
}

export async function renderAdminPagesEditorPage(
  clientOrRepo: any,
  options: {
    tab?: string;
    section?: string;
    siteName?: string;
    answeringEnabled?: boolean;
    initialSettings?: Record<string, unknown>;
    nonce?: string;
  } = {}
): Promise<string> {
  const cfg = loadConfig();
  const rawTab = options.tab || options.section;
  const activeTab: AboutTabKey = rawTab === 'history' ? 'history' : 'content';

  let settingsObj: Record<string, unknown> = options.initialSettings || {};
  if (!options.initialSettings && typeof clientOrRepo?.settings?.get === 'function') {
    try {
      settingsObj = ((await clientOrRepo.settings.get()) as Record<string, unknown>) || {};
    } catch {
      settingsObj = {};
    }
  }

  const pagesMap = ((settingsObj as any)?.pages || {}) as Record<string, any>;
  const aboutRec = (pagesMap.about && typeof pagesMap.about === 'object' ? pagesMap.about : {}) as Record<string, any>;
  const aboutVal =
    typeof aboutRec.about === 'string'
      ? aboutRec.about
      : typeof aboutRec.body_md === 'string'
        ? aboutRec.body_md
        : '';
  const nowVal =
    typeof aboutRec.now === 'string'
      ? aboutRec.now
      : typeof pagesMap.now?.body_md === 'string'
        ? String(pagesMap.now.body_md)
        : '';
  const usesVal =
    typeof aboutRec.uses === 'string'
      ? aboutRec.uses
      : typeof pagesMap.uses?.body_md === 'string'
        ? String(pagesMap.uses.body_md)
        : '';

  const revisions: AboutRevision[] = Array.isArray(aboutRec.revisions) ? aboutRec.revisions : [];

  const tabsHtml = `<div data-c="Tabs" data-rel="tabs" class="lp-tabs" role="tablist" aria-label="About sections">
    <a id="about-tab-content" href="/admin/pages?tab=content" role="tab" aria-controls="about-panel-content" aria-selected="${activeTab === 'content' ? 'true' : 'false'}" data-about-tab="content" class="lp-tab${activeTab === 'content' ? ' lp-tab-active' : ''}">Content</a>
    <a id="about-tab-history" href="/admin/pages?tab=history" role="tab" aria-controls="about-panel-history" aria-selected="${activeTab === 'history' ? 'true' : 'false'}" data-about-tab="history" class="lp-tab${activeTab === 'history' ? ' lp-tab-active' : ''}">Revision history</a>
  </div>`;

  const revListHtml =
    revisions.length > 0
      ? renderList({
          id: 'pages-revisions-list',
          variant: 'plain',
          itemsHtml: revisions
            .slice()
            .reverse()
            .map((rev, idx) =>
              renderItem({
                id: `about-rev-${rev.id}`,
                title: `Revision ${revisions.length - idx}`,
                subtitle: `Saved ${formatAdminDateTime(rev.savedAt)}`,
                body: summarizeRevision(rev),
                statusLabel: idx === 0 ? 'Current' : undefined,
                statusTone: idx === 0 ? 'neutral' : undefined,
                actions:
                  idx > 0
                    ? {
                        textAction: {
                          label: 'Delete',
                          variant: 'text-danger',
                          destructive: true,
                          consequence: 'irreversible',
                          dataAttrs: { 'delete-revision-id': rev.id },
                        },
                      }
                    : undefined,
              })
            )
            .join(''),
        })
      : renderEmptyState({
          id: 'pages-revisions-empty',
          body: 'No revisions saved yet.',
        });

  const bodyHtml = `
    <div id="about-panel-content" role="tabpanel" aria-labelledby="about-tab-content"${activeTab !== 'content' ? ' hidden' : ''}>
      <form id="admin-pages-form" class="lp-stack lp-gap-section">
        ${renderFormSection({
          id: 'pages-editor-section',
          title: 'Content',
          fieldsHtml: `
            ${renderField({
              kind: 'textarea',
              id: 'about-field-about',
              name: 'about',
              label: 'About',
              value: aboutVal,
              rows: 6,
              placeholder: 'Introduce yourself.',
              help: 'Introduce yourself.',
            })}
            ${renderField({
              kind: 'textarea',
              id: 'about-field-now',
              name: 'now',
              label: 'Now',
              value: nowVal,
              rows: 6,
              placeholder: 'What I am currently focused on.',
              help: 'What I am currently focused on.',
            })}
            ${renderField({
              kind: 'textarea',
              id: 'about-field-uses',
              name: 'uses',
              label: 'Uses',
              value: usesVal,
              rows: 6,
              placeholder: 'Tools, stack, and hardware I rely on.',
              help: 'Tools, stack, and hardware I rely on.',
            })}
          `,
        })}

        ${renderActionBar({
          pageLevel: true,
          primary: { id: 'btn-save-page-section', label: 'Save', variant: 'primary', type: 'button' },
        })}
      </form>
    </div>

    <div id="about-panel-history" role="tabpanel" aria-labelledby="about-tab-history"${activeTab !== 'history' ? ' hidden' : ''}>
      ${renderFormSection({
        id: 'pages-revisions-section',
        title: 'Revision history',
        fieldsHtml: revListHtml,
      })}
    </div>

    <script${options.nonce ? ` nonce="${escapeHtml(options.nonce)}"` : ''}>
      ${ADMIN_API_CLIENT_SCRIPT}
      (function () {
        var emitToast = function (msg, tone, opts) {
          if (typeof window.showToast === 'function' && msg) {
            window.showToast(Object.assign({ message: String(msg), tone: tone || 'neutral' }, opts || {}));
          }
        };

        var tabs = Array.from(document.querySelectorAll('[data-about-tab]'));
        var panelContent = document.getElementById('about-panel-content');
        var panelHistory = document.getElementById('about-panel-history');

        var activateTab = function (key, pushUrl) {
          var active = key === 'history' ? 'history' : 'content';
          tabs.forEach(function (t) {
            var isMatch = t.getAttribute('data-about-tab') === active;
            t.setAttribute('aria-selected', isMatch ? 'true' : 'false');
            t.classList.toggle('lp-tab-active', isMatch);
          });
          if (panelContent) panelContent.hidden = active !== 'content';
          if (panelHistory) panelHistory.hidden = active !== 'history';
          if (pushUrl && window.history && typeof window.history.pushState === 'function') {
            window.history.pushState({ tab: active }, '', '/admin/pages?tab=' + encodeURIComponent(active));
          }
        };

        var syncFromUrl = function () {
          var params = new URLSearchParams(window.location.search);
          var qTab = params.get('tab') || params.get('section');
          if (qTab === 'history' || qTab === 'content') {
            activateTab(qTab, false);
          }
        };
        syncFromUrl();

        tabs.forEach(function (tab, idx) {
          tab.addEventListener('click', function (e) {
            e.preventDefault();
            activateTab(tab.getAttribute('data-about-tab') || 'content', true);
          });
          tab.addEventListener('keydown', function (e) {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
            e.preventDefault();
            var nextIdx = e.key === 'ArrowRight' ? (idx + 1) % tabs.length : (idx - 1 + tabs.length) % tabs.length;
            tabs[nextIdx].focus();
            activateTab(tabs[nextIdx].getAttribute('data-about-tab') || 'content', true);
          });
        });
        window.addEventListener('popstate', syncFromUrl);

        var btn = document.getElementById('btn-save-page-section');
        var aboutEl = document.getElementById('about-field-about');
        var nowEl = document.getElementById('about-field-now');
        var usesEl = document.getElementById('about-field-uses');
        [aboutEl, nowEl, usesEl].forEach(function (el) {
          if (!el) return;
          el.addEventListener('input', function () {
            if (aboutEl && aboutEl.getAttribute('aria-invalid') === 'true') {
              aboutEl.removeAttribute('aria-invalid');
            }
          });
        });

        if (btn && aboutEl && nowEl && usesEl) {
          btn.addEventListener('click', async function () {
            var about = aboutEl.value;
            var now = nowEl.value;
            var uses = usesEl.value;
            if (!about.trim() && !now.trim() && !uses.trim()) {
              aboutEl.setAttribute('aria-invalid', 'true');
              try { aboutEl.focus(); } catch {}
              emitToast('Content cannot be empty.', 'danger');
              return;
            }
            btn.disabled = true;
            try {
              var res = await apiClient('/api/settings/pages/about', {
                method: 'PUT',
                body: JSON.stringify({ about: about, now: now, uses: uses, body_md: about }),
              });
              if (res && res.ok) {
                emitToast('Saved revision.', 'success', { persistAcrossReload: true });
                window.location.reload();
              } else {
                var errData = res ? await res.json().catch(function () { return {}; }) : {};
                var saveErr = errData && errData.message ? String(errData.message) : 'Could not save About page.';
                emitToast(saveErr, 'danger');
                btn.disabled = false;
              }
            } catch {
              emitToast('Could not save About page.', 'danger');
              btn.disabled = false;
            }
          });
        }

        if (panelHistory) {
          panelHistory.addEventListener('click', async function (e) {
            var target = e.target && e.target.closest ? e.target.closest('[data-delete-revision-id]') : null;
            if (!target) return;
            var revId = target.getAttribute('data-delete-revision-id');
            if (!revId) return;
            target.disabled = true;
            try {
              var res = await apiClient('/api/settings/pages/about/revisions/' + encodeURIComponent(revId), {
                method: 'DELETE',
              });
              if (res && res.ok) {
                var row = target.closest('[data-c="Item"]');
                if (row && row.parentNode) row.parentNode.removeChild(row);
                emitToast('Revision deleted.', 'success');
              } else {
                var errData = res ? await res.json().catch(function () { return {}; }) : {};
                var delErr = errData && errData.message ? String(errData.message) : 'Could not delete revision.';
                emitToast(delErr, 'danger');
                target.disabled = false;
              }
            } catch {
              emitToast('Could not delete revision.', 'danger');
              target.disabled = false;
            }
          });
        }
      })();
    </script>`;

  const content = renderPageTemplate({
    title: 'About',
    description: 'Edit the About page.',
    archetype: 'list',
    tabsHtml,
    bodyHtml,
  });

  return renderAdminShell('About', '/admin/pages', content, {
    siteName: options.siteName ?? cfg.PUBLIC_SITE_NAME,
    answeringEnabled: options.answeringEnabled,
    nonce: options.nonce,
  });
}
