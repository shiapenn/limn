import { loadConfig } from '@limn/config';
import {
  ADMIN_DATETIME_FORMATTER_SCRIPT,
  ADMIN_FORMAT_BYTES_SCRIPT,
  ADMIN_PLURAL_HELPER_SCRIPT,
} from '@limn/ui-core';
import { escapeHtml } from '../../lib/html.js';
import { ADMIN_API_CLIENT_SCRIPT } from '../../lib/admin-api-client.js';
import { renderAdminShell, renderPageTemplate } from '../../layouts/admin-shell.js';
import { renderActionBar, renderButton } from '../../primitives/index.js';
import { renderDialog, renderPageNotice } from '../../components/index.js';

export type MediaFilterStatus = 'all' | 'in-use' | 'unused';

export async function renderAdminMediaPage(
  _clientOrRepo: unknown,
  options: { status?: string; siteName?: string; answeringEnabled?: boolean; nonce?: string } = {}
): Promise<string> {
  const cfg = loadConfig();
  const activeStatus: MediaFilterStatus =
    options.status === 'in-use' || options.status === 'unused' ? options.status : 'all';

  const tabsHtml = `<nav class="lp-tabs" role="tablist" aria-label="Filter media files">
    <a id="media-tab-all" href="/admin/media" role="tab" aria-selected="${activeStatus === 'all' ? 'true' : 'false'}" class="lp-tab${activeStatus === 'all' ? ' lp-tab-active' : ''}">All</a>
    <a id="media-tab-in-use" href="/admin/media?status=in-use" role="tab" aria-selected="${activeStatus === 'in-use' ? 'true' : 'false'}" class="lp-tab${activeStatus === 'in-use' ? ' lp-tab-active' : ''}">In use</a>
    <a id="media-tab-unused" href="/admin/media?status=unused" role="tab" aria-selected="${activeStatus === 'unused' ? 'true' : 'false'}" class="lp-tab${activeStatus === 'unused' ? ' lp-tab-active' : ''}">Unused</a>
  </nav>`;

  const deleteDialogHtml = renderDialog({
    id: 'media-delete-dialog',
    title: 'Delete file?',
    bodyHtml: `
      <div class="lp-stack lp-gap-related">
        <div id="media-delete-filename" data-c="Text" data-purpose="value" class="lp-type-body">Selected file</div>
        <div data-c="Text" data-purpose="helper" class="lp-type-meta">This removes the file permanently from storage.</div>
      </div>
    `,
    footerHtml: `
      ${renderActionBar({
        level: 'dialog',
        primary: { id: 'btn-media-delete-confirm', label: 'Delete file', variant: 'danger', consequence: 'irreversible', type: 'button' },
        textAction: { id: 'btn-media-delete-cancel', label: 'Cancel', variant: 'text', type: 'button', dataAttrs: { 'lp-dialog-close': 'true' } },
      })}
      ${renderPageNotice({ id: 'media-delete-error', tone: 'danger', message: '', role: 'none', hidden: true })}
    `,
  });

  const pruneDialogHtml = renderDialog({
    id: 'media-prune-dialog',
    title: 'Delete unused files?',
    bodyHtml: `
      <div class="lp-stack lp-gap-related">
        <div id="media-prune-summary" data-c="Text" data-purpose="value" class="lp-type-body">No unused files selected.</div>
        <div data-c="Text" data-purpose="helper" class="lp-type-meta">Files referenced by entries are never deleted.</div>
      </div>
    `,
    footerHtml: renderActionBar({
      level: 'dialog',
      primary: { id: 'btn-media-prune-confirm', label: 'Delete unused files', variant: 'danger', consequence: 'irreversible', type: 'button' },
      textAction: { id: 'btn-media-prune-cancel', label: 'Cancel', variant: 'text', type: 'button', dataAttrs: { 'lp-dialog-close': 'true' } },
    }),
  });

  const unusedBulkHtml =
    activeStatus === 'unused'
      ? `<div id="media-unused-bulk" class="lp-is-hidden" hidden>
          ${renderActionBar({
            level: 'item',
            textAction: {
              id: 'btn-media-remove-unused',
              label: 'Delete unused files',
              variant: 'text-danger',
              consequence: 'irreversible',
              type: 'button',
              size: 'sm',
            },
          })}
        </div>`
      : '';

  const bodyHtml = `
    <div class="lp-stack lp-gap-related" data-media-filter="${escapeHtml(activeStatus)}">
      <div id="media-summary-line" data-c="Text" data-purpose="meta" class="lp-type-meta">Loading files…</div>
      ${tabsHtml}
      ${unusedBulkHtml}
      <div id="media-list-container" data-c="List" data-variant="plain" class="lp-list lp-list-plain">
        <div class="lp-type-meta">Loading media files...</div>
      </div>
    </div>
    ${deleteDialogHtml}
    ${pruneDialogHtml}
    <script${options.nonce ? ` nonce="${escapeHtml(options.nonce)}"` : ''}>
      (function() {
        ${ADMIN_API_CLIENT_SCRIPT}
        ${ADMIN_DATETIME_FORMATTER_SCRIPT}
        ${ADMIN_FORMAT_BYTES_SCRIPT}
        ${ADMIN_PLURAL_HELPER_SCRIPT}

        const activeFilter = '${activeStatus}';
        const listEl = document.getElementById('media-list-container');
        const summaryLineEl = document.getElementById('media-summary-line');
        const removeUnusedBtn = document.getElementById('btn-media-remove-unused');
        const unusedBulk = document.getElementById('media-unused-bulk');
        const delDialog = document.getElementById('media-delete-dialog');
        const delFilename = document.getElementById('media-delete-filename');
        const delError = document.getElementById('media-delete-error');
        const delConfirm = document.getElementById('btn-media-delete-confirm');
        const delCancel = document.getElementById('btn-media-delete-cancel');
        const pruneDialog = document.getElementById('media-prune-dialog');
        const pruneSummary = document.getElementById('media-prune-summary');
        const pruneConfirm = document.getElementById('btn-media-prune-confirm');
        const pruneCancel = document.getElementById('btn-media-prune-cancel');

        let allItems = [];
        let pendingDeleteId = null;
        let lastTrigger = null;

        function esc(s) {
          return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        }
        function setNotice(el, msg) {
          if (!el) return;
          const body = el.querySelector('.lp-notice-text') || el;
          body.textContent = msg || '';
          if (msg) {
            el.setAttribute('role', 'alert');
            el.removeAttribute('hidden');
            el.classList.remove('lp-is-hidden');
          } else {
            el.removeAttribute('role');
            el.setAttribute('hidden', '');
            el.classList.add('lp-is-hidden');
          }
        }
        function openModal(dlg, trigger) {
          lastTrigger = trigger || document.activeElement;
          if (dlg) dlg.removeAttribute('hidden');
        }
        function closeModal(dlg) {
          if (dlg) dlg.setAttribute('hidden', '');
          if (lastTrigger && typeof lastTrigger.focus === 'function') lastTrigger.focus();
        }
        function isItemInUse(m) {
          return Number(m.reference_count || 0) > 0 || Number(m.public_reference_count || 0) > 0;
        }

        function renderThumb(m) {
          const mime = String(m.mime_type || '');
          const src = '/api/media/' + encodeURIComponent(m.id);
          if (mime.indexOf('video/') === 0) {
            return '<video class="lp-item-thumb-media" src="' + src + '#t=0.001" preload="auto" muted playsinline aria-hidden="true"></video>';
          }
          return '<img class="lp-item-thumb-media" data-media-thumb="true" src="' + src + '" alt="" width="48" height="48" />';
        }

        function renderRows() {
          if (!listEl) return;
          const filtered = allItems.filter(function(m) {
            if (activeFilter === 'in-use') return isItemInUse(m);
            if (activeFilter === 'unused') return !isItemInUse(m);
            return true;
          });
          const unusedItems = allItems.filter(function(m) { return !isItemInUse(m); });
          const totalBytes = filtered.reduce(function(acc, m) { return acc + Number(m.size_bytes || 0); }, 0);
          if (summaryLineEl) {
            summaryLineEl.textContent = lpPluralize(filtered.length, 'file', 'files') + ' · ' + lpFormatBytes(totalBytes);
          }

          if (removeUnusedBtn && unusedBulk) {
            const labelSpan = removeUnusedBtn.querySelector('span') || removeUnusedBtn;
            labelSpan.textContent = 'Delete ' + lpPluralize(unusedItems.length, 'unused file', 'unused files');
            const hideBulk = unusedItems.length < 2;
            unusedBulk.classList.toggle('lp-is-hidden', hideBulk);
            if (hideBulk) unusedBulk.setAttribute('hidden', '');
            else unusedBulk.removeAttribute('hidden');
          }

          if (filtered.length === 0) {
            const emptyMsg = activeFilter === 'unused'
              ? 'No unused media files.'
              : activeFilter === 'in-use'
                ? 'No media files are currently referenced by entries.'
                : 'No media files uploaded yet.';
            listEl.innerHTML = '<div class="lp-empty-state"><p data-c="Text" data-variant="description" data-purpose="empty" class="lp-empty-body">' + emptyMsg + '</p></div>';
            listEl.setAttribute('data-media-loaded', 'true');
            return;
          }

          const hasMixed = new Set(filtered.map(isItemInUse)).size > 1;
          const showStatus = activeFilter === 'all' && hasMixed;

          listEl.innerHTML = filtered.map(function(m) {
            const refs = Array.isArray(m.referenced_by)
              ? m.referenced_by.filter(function(r) { return r && typeof r.id === 'string' && r.id.length > 0; })
              : [];
            const refCount = Math.max(Number(m.reference_count || 0), Number(m.public_reference_count || 0), refs.length);
            const inUse = isItemInUse(m) || refs.length > 0;
            const dateStr = lpFormatAdminDate(m.created_at) || 'Unknown date';
            const segments = [
              '<span class="lp-item-meta-field">' + esc(lpFormatBytes(m.size_bytes)) + '</span>',
              '<span class="lp-item-meta-field">' + esc(dateStr) + '</span>',
            ];
            let refsPanelHtml = '';
            if (inUse && activeFilter !== 'unused') {
              if (refs.length === 1) {
                const entryHref = '/admin/entries/' + encodeURIComponent(refs[0].id);
                const entryTitle = refs[0].title || refs[0].id;
                segments.push('<span class="lp-item-meta-field"><a data-c="Text" href="' + entryHref + '" class="lp-item-link" data-media-entry-link="true" title="' + esc(entryTitle) + '">Used in 1 entry</a></span>');
              } else if (refs.length > 1) {
                const panelId = 'media-refs-' + esc(m.id);
                segments.push('<span class="lp-item-meta-field"><button type="button" data-c="Button" class="lp-btn lp-btn-text lp-btn-sm" data-media-refs-toggle="' + esc(m.id) + '" aria-expanded="false" aria-controls="' + panelId + '"><span>Used in ' + lpPluralize(refs.length, 'entry', 'entries') + '</span></button></span>');
                const linksHtml = refs.map(function(ref) {
                  const href = '/admin/entries/' + encodeURIComponent(ref.id);
                  return '<li><a data-c="Text" href="' + href + '" class="lp-item-link" data-media-entry-link="true">' + esc(ref.title || ref.id) + '</a></li>';
                }).join('');
                refsPanelHtml = '<div id="' + panelId + '" class="lp-stack lp-gap-related lp-is-hidden" data-media-refs-list="' + esc(m.id) + '" hidden><ul class="lp-stack lp-gap-related">' + linksHtml + '</ul></div>';
              } else {
                segments.push('<span class="lp-item-meta-field"><a data-c="Text" href="/admin/entries" class="lp-item-link">Used in ' + lpPluralize(refCount, 'entry', 'entries') + '</a></span>');
              }
            }
            const metaHtml = segments.join('<span class="lp-item-meta-sep" aria-hidden="true">·</span>');
            const deleteBtnHtml = !inUse
              ? '<button type="button" data-c="Button" class="lp-btn lp-btn-text lp-btn-text-danger lp-btn-sm" data-destructive="true" data-consequence="irreversible" data-media-delete="' + esc(m.id) + '" data-media-name="' + esc(m.original_filename || m.id) + '"><span>Delete</span></button>'
              : '';
            return lpRenderItem({
              variant: 'media',
              attributes: 'data-media-id="' + esc(m.id) + '"' + (inUse ? ' data-media-in-use="true"' : ' data-media-unused="true"'),
              thumbHtml: renderThumb(m),
              title: m.original_filename || m.id,
              statusLabel: showStatus ? (inUse ? 'In use' : 'Unused') : '',
              statusTone: 'neutral',
              metaHtml: metaHtml,
              actionsHtml: deleteBtnHtml,
              afterActionsHtml: refsPanelHtml,
            });
          }).join('');
          listEl.setAttribute('data-media-loaded', 'true');

          listEl.querySelectorAll('[data-media-refs-toggle]').forEach(function(btn) {
            btn.addEventListener('click', function() {
              const targetId = btn.getAttribute('aria-controls');
              const panel = targetId ? document.getElementById(targetId) : null;
              if (!panel) return;
              const isOpen = !panel.hasAttribute('hidden');
              if (isOpen) {
                panel.setAttribute('hidden', '');
                panel.classList.add('lp-is-hidden');
                btn.setAttribute('aria-expanded', 'false');
              } else {
                panel.removeAttribute('hidden');
                panel.classList.remove('lp-is-hidden');
                btn.setAttribute('aria-expanded', 'true');
              }
            });
          });

          listEl.querySelectorAll('[data-media-delete]').forEach(function(btn) {
            btn.addEventListener('click', function() {
              pendingDeleteId = btn.getAttribute('data-media-delete');
              if (delFilename) delFilename.textContent = btn.getAttribute('data-media-name') || 'Selected file';
              setNotice(delError, '');
              openModal(delDialog, btn);
            });
          });
        }

        async function loadMedia() {
          try {
            const res = await apiClient('/api/media', { method: 'GET' });
            if (!res.ok) return;
            const data = await res.json();
            allItems = Array.isArray(data.items) ? data.items : [];
            renderRows();
          } catch {}
        }

        if (delCancel) delCancel.addEventListener('click', function() { closeModal(delDialog); });
        if (pruneCancel) pruneCancel.addEventListener('click', function() { closeModal(pruneDialog); });
        document.querySelectorAll('#media-delete-dialog [data-lp-dialog-close], #media-delete-dialog .lp-overlay-close').forEach(function(el) {
          el.addEventListener('click', function() { closeModal(delDialog); });
        });
        document.querySelectorAll('#media-prune-dialog [data-lp-dialog-close], #media-prune-dialog .lp-overlay-close').forEach(function(el) {
          el.addEventListener('click', function() { closeModal(pruneDialog); });
        });

        if (delConfirm) {
          delConfirm.addEventListener('click', async function() {
            if (!pendingDeleteId) return;
            delConfirm.setAttribute('aria-busy', 'true');
            try {
              const res = await apiClient('/api/media/' + encodeURIComponent(pendingDeleteId), { method: 'DELETE' });
              if (res.ok) {
                closeModal(delDialog);
                await loadMedia();
              } else {
                const data = await res.json().catch(function() { return {}; });
                setNotice(delError, data.error || ('Delete failed (HTTP ' + res.status + ').'));
              }
            } catch {
              setNotice(delError, 'Network error deleting file.');
            } finally {
              delConfirm.removeAttribute('aria-busy');
            }
          });
        }

        if (removeUnusedBtn) {
          removeUnusedBtn.addEventListener('click', function() {
            const unused = allItems.filter(function(m) { return !isItemInUse(m); });
            const totalFreed = unused.reduce(function(acc, m) { return acc + Number(m.size_bytes || 0); }, 0);
            if (pruneSummary) {
              pruneSummary.textContent = unused.length > 0
                ? ('Delete ' + lpPluralize(unused.length, 'unused file', 'unused files') + '? Frees ' + lpFormatBytes(totalFreed) + '.')
                : 'There are no unused files to delete.';
            }
            openModal(pruneDialog, removeUnusedBtn);
          });
        }

        if (pruneConfirm) {
          pruneConfirm.addEventListener('click', async function() {
            const unused = allItems.filter(function(m) { return !isItemInUse(m); });
            pruneConfirm.setAttribute('aria-busy', 'true');
            for (let i = 0; i < unused.length; i++) {
              await apiClient('/api/media/' + encodeURIComponent(unused[i].id), { method: 'DELETE' }).catch(function() {});
            }
            pruneConfirm.removeAttribute('aria-busy');
            closeModal(pruneDialog);
            await loadMedia();
          });
        }

        loadMedia();
      })();
    </script>
  `;

  const content = renderPageTemplate({
    title: 'Media',
    description: 'Uploaded images and videos across your entries.',
    archetype: 'list',
    bodyHtml,
  });

  return renderAdminShell('Media', '/admin/media', content, {
    siteName: options.siteName ?? cfg.PUBLIC_SITE_NAME,
    answeringEnabled: options.answeringEnabled,
    nonce: options.nonce,
  });
}
