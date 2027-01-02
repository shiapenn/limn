import { ADMIN_DATETIME_FORMATTER_SCRIPT } from '@limn/ui-core';
import { ADMIN_API_CLIENT_SCRIPT } from '../../../lib/admin-api-client.js';

export const ENTRIES_LIST_SCRIPT = `<script>
(function() {
  ${ADMIN_API_CLIENT_SCRIPT}
  ${ADMIN_DATETIME_FORMATTER_SCRIPT}
  const stateEl = document.getElementById('entries-filter-state');
  const typeEl = document.getElementById('entries-filter-type');
  const searchEl = document.getElementById('entries-search');
  const regionEl = document.getElementById('entries-list-region');
  const emptyEl = document.getElementById('entries-empty-state');
  const errorEl = document.getElementById('entries-error-banner');
  const loadingEl = document.getElementById('entries-loading-banner');
  const offlineEl = document.getElementById('entries-offline-banner');
  const paginationEl = document.getElementById('entries-pagination');
  const pageSummaryEl = document.getElementById('entries-page-summary');
  const prevBtn = document.getElementById('btn-entries-prev');
  const nextBtn = document.getElementById('btn-entries-next');

  const delDialog = document.getElementById('entries-delete-dialog');
  const delInput = document.getElementById('entries-delete-confirm-input');
  const delConfirmBtn = document.getElementById('btn-entries-delete-confirm');
  const delCancelBtn = document.getElementById('entries-delete-cancel');

  // WP-18.14d V120: Primary "New entry" menu popover (reuses .lp-popover-menu)
  const newMenuBtn = document.getElementById('btn-entries-new');
  const newMenuPop = document.getElementById('entries-new-menu');
  if (newMenuBtn && newMenuPop) {
    const getItems = () => Array.from(newMenuPop.querySelectorAll('[role="menuitem"]'));
    const closeMenu = (returnFocus) => {
      if (newMenuPop.hasAttribute('hidden')) return;
      newMenuPop.setAttribute('hidden', '');
      newMenuBtn.setAttribute('aria-expanded', 'false');
      if (returnFocus) newMenuBtn.focus();
    };
    const openMenu = (focusFirst) => {
      newMenuPop.removeAttribute('hidden');
      newMenuBtn.setAttribute('aria-expanded', 'true');
      if (focusFirst) {
        const first = getItems()[0];
        if (first) first.focus();
      }
    };
    newMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (newMenuPop.hasAttribute('hidden')) openMenu(false);
      else closeMenu(false);
    });
    newMenuBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        openMenu(true);
      } else if (e.key === 'Escape') {
        closeMenu(true);
      }
    });
    newMenuPop.addEventListener('keydown', (e) => {
      const items = getItems();
      const idx = items.indexOf(document.activeElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
      } else if (e.key === 'ArrowDown' && items.length) {
        e.preventDefault();
        items[(idx + 1) % items.length].focus();
      } else if (e.key === 'ArrowUp' && items.length) {
        e.preventDefault();
        items[(idx - 1 + items.length) % items.length].focus();
      }
    });
    document.addEventListener('click', (e) => {
      if (!newMenuPop.contains(e.target) && e.target !== newMenuBtn) closeMenu(false);
    });
  }

  let currentPage = Math.max(1, Number(paginationEl && paginationEl.getAttribute('data-current-page')) || 1);
  let totalPages = Math.max(1, Number(paginationEl && paginationEl.getAttribute('data-total-pages')) || 1);
  let pendingDeleteId = '';

  const syncOffline = () => {
    if (!offlineEl) return;
    if (navigator.onLine === false) offlineEl.removeAttribute('hidden');
    else offlineEl.setAttribute('hidden', '');
  };
  window.addEventListener('online', syncOffline);
  window.addEventListener('offline', syncOffline);
  syncOffline();

  const levelIndex = (lvl) => {
    if (lvl === 'L3') return 4;
    if (lvl === 'L2') return 3;
    if (lvl === 'L1') return 2;
    return 1;
  };

  const escapeHtml = (s) =>
    String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const renderRows = (entries) => {
    if (!regionEl) return;
    if (!entries.length) {
      regionEl.innerHTML = '';
      if (emptyEl) emptyEl.removeAttribute('hidden');
      return;
    }
    if (emptyEl) emptyEl.setAttribute('hidden', '');
    regionEl.innerHTML = entries.map((e) => {
      const visLabel = e.visibility === 'private' ? 'Draft' : e.visibility === 'unlisted' ? 'Unlisted' : 'Public';
      const visTone = e.visibility === 'private' ? 'neutral' : e.visibility === 'unlisted' ? 'warn' : 'ok';
      const subtitle = String(e.profile || 'freeform')
        .replace(/-/g, ' ')
        .replace(/^\\w/, (ch) => ch.toUpperCase());
      const updatedTs = e.updated_at || (e.revision && e.revision.written_at) || e.created_at;
      const meta = updatedTs ? 'Updated ' + lpFormatAdminDate(updatedTs) : undefined;
      return lpRenderItem({
        href: '/admin/entries/' + encodeURIComponent(e.id),
        title: e.title || 'Untitled',
        subtitle,
        meta,
        statusLabel: visLabel,
        statusTone: visTone,
        showChevron: true,
        attributes: 'data-entry-row="' + escapeHtml(e.id) + '"',
      });
    }).join('');
    bindRowClicks();
  };

  const bindRowClicks = () => {
    document.querySelectorAll('#entries-list-region .lp-entries-row').forEach((row) => {
      row.addEventListener('click', (ev) => {
        if (ev.target && ev.target.closest && ev.target.closest('a, button')) return;
        const id = row.getAttribute('data-entry-row');
        if (id) window.location.href = '/admin/entries/' + encodeURIComponent(id);
      });
    });
  };
  bindRowClicks();

  const loadEntries = async (pageNum) => {
    currentPage = pageNum || 1;
    if (loadingEl) loadingEl.removeAttribute('hidden');
    if (errorEl) errorEl.setAttribute('hidden', '');
    try {
      const vis = stateEl && stateEl.value !== 'all' ? stateEl.value : 'all';
      const type = typeEl && typeEl.value !== 'all' ? typeEl.value : '';
      const q = searchEl ? searchEl.value.trim() : '';
      const params = new URLSearchParams({ visibility: vis, page: String(currentPage), limit: '10' });
      if (type) params.set('type', type);
      if (q) params.set('q', q);
      const res = await apiClient('/api/entries?' + params.toString());
      const data = res && typeof res.json === 'function' ? await res.json() : (res || {});
      const entriesArr = Array.isArray(data.entries) ? data.entries : [];
      const totalCount = typeof data.total === 'number' ? data.total : entriesArr.length;
      totalPages = Math.max(1, data.totalPages || Math.ceil(totalCount / 10) || 1);
      const resolvedPage = data.page || currentPage || 1;
      renderRows(entriesArr);
      if (pageSummaryEl) {
        const regEl = pageSummaryEl.querySelector('.lp-entries-pagination-regular');
        const cmpEl = pageSummaryEl.querySelector('.lp-entries-pagination-compact');
        if (regEl) regEl.textContent = 'Page ' + resolvedPage + ' of ' + totalPages + ' · ' + totalCount + ' total';
        if (cmpEl) cmpEl.textContent = resolvedPage + ' / ' + totalPages;
        if (!regEl && !cmpEl) pageSummaryEl.textContent = 'Page ' + resolvedPage + ' of ' + totalPages + ' · ' + totalCount + ' total';
      }
      if (prevBtn) prevBtn.disabled = currentPage <= 1;
      if (nextBtn) nextBtn.disabled = currentPage >= totalPages;
      if (paginationEl) {
        paginationEl.setAttribute('data-current-page', String(resolvedPage));
        paginationEl.setAttribute('data-total-pages', String(totalPages));
        if (totalPages <= 1) {
          paginationEl.setAttribute('hidden', '');
          paginationEl.classList.add('lp-is-hidden');
        } else {
          paginationEl.removeAttribute('hidden');
          paginationEl.classList.remove('lp-is-hidden');
        }
      }
    } catch (_err) {
      if (errorEl) errorEl.removeAttribute('hidden');
    } finally {
      if (loadingEl) loadingEl.setAttribute('hidden', '');
    }
  };

  if (stateEl) stateEl.addEventListener('change', () => loadEntries(1));
  if (typeEl) typeEl.addEventListener('change', () => loadEntries(1));
  if (searchEl) {
    let searchTimer = null;
    searchEl.addEventListener('input', () => {
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(() => loadEntries(1), 300);
    });
    searchEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (searchTimer) clearTimeout(searchTimer);
        loadEntries(1);
      }
    });
  }
  if (prevBtn) prevBtn.addEventListener('click', () => { if (currentPage > 1) loadEntries(currentPage - 1); });
  if (nextBtn) nextBtn.addEventListener('click', () => { if (currentPage < totalPages) loadEntries(currentPage + 1); });

  if (delInput && delConfirmBtn) {
    delInput.addEventListener('input', () => {
      delConfirmBtn.disabled = delInput.value.trim() !== 'DELETE';
    });
    delConfirmBtn.addEventListener('click', async () => {
      if (!pendingDeleteId || delInput.value.trim() !== 'DELETE') return;
      delConfirmBtn.disabled = true;
      await apiClient('/api/entries/' + encodeURIComponent(pendingDeleteId), { method: 'DELETE' });
      if (delDialog) delDialog.setAttribute('hidden', '');
      pendingDeleteId = '';
      loadEntries(currentPage);
    });
  }
  if (delCancelBtn && delDialog) {
    delCancelBtn.addEventListener('click', () => {
      delDialog.setAttribute('hidden', '');
      pendingDeleteId = '';
    });
  }
})();
</script>`;
