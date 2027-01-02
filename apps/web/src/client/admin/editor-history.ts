import { EDITOR_STRINGS } from '../../strings/admin/editor.js';
import { apiRequest } from './api-request.js';
import type { EditorContext } from './editor-context.js';
import { showToast } from './toast.js';

interface RevisionPreview {
  id: string;
  body_md: string;
  valid_from?: string;
  temporal_level?: string;
  dateLabel: string;
}

function formatRevisionDate(raw: string): string {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw || 'Revision';
  const day = d.getUTCDate();
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()];
  const yr = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${day} ${mon} ${yr}, ${hh}:${mm}`;
}

function buildHistoryExcerpt(md: string): string {
  const lines = String(md ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  // Strip leading markdown headings so excerpt starts with body copy, not concatenated heading+body
  const nonHeadingLines = lines.filter((l) => !/^#{1,6}\s+/.test(l));
  const source = (
    nonHeadingLines.length > 0 ? nonHeadingLines : lines.map((l) => l.replace(/^#{1,6}\s+/, ''))
  ).join(' ');
  const cleaned = source
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || '(Empty body)';
}

export interface EditorHistoryController {
  loadHistoryDrawer: () => Promise<void>;
}

export function initEditorHistory(ctx: EditorContext): EditorHistoryController {
  // Left History drawer (WP-18.14d V118: replaces entry list with current entry revision history)
  const entriesDrawer = document.getElementById('ref-entries-drawer');
  const historyToggleBtn = document.getElementById('ref-btn-history');
  if (historyToggleBtn) {
    historyToggleBtn.setAttribute('aria-pressed', 'false');
    historyToggleBtn.setAttribute('aria-expanded', 'false');
    historyToggleBtn.setAttribute('aria-controls', 'ref-entries-drawer');
  }
  const historyCloseBtn = document.getElementById('ref-btn-history-close');
  const historyListEl = document.getElementById('ref-history-list');
  const historyBannerEl = document.getElementById('ref-history-banner');
  const historyBannerTextEl = document.getElementById('ref-history-banner-text');
  const historyRestoreBtn = document.getElementById('ref-history-restore-btn');
  const historyBackBtn = document.getElementById('ref-history-back-btn');

  let liveBodySnapshot = ctx.bodyInput?.value ?? '';
  let viewingRevision: RevisionPreview | null = null;

  const exitRevisionPreview = () => {
    if (!viewingRevision) return;
    viewingRevision = null;
    if (historyBannerEl) {
      historyBannerEl.setAttribute('hidden', '');
      historyBannerEl.classList.add('lp-is-hidden');
    }
    if (ctx.bodyInput) {
      ctx.bodyInput.value = liveBodySnapshot;
      ctx.bodyInput.readOnly = false;
    }
    const pm = document.querySelector<HTMLElement>('#ref-tiptap-editor .ProseMirror');
    if (pm) pm.setAttribute('contenteditable', 'true');
    if (ctx.titleInput) ctx.titleInput.readOnly = false;
    (window as any).__lp_set_editor_markdown?.(liveBodySnapshot);
  };

  const renderEmptyHistory = () => {
    if (!historyListEl) return;
    historyListEl.innerHTML =
      '<div data-c="Item" class="lp-history-card"><div class="lp-history-card-head"><span class="lp-item-title">No saved versions yet.</span></div></div>';
  };

  const loadHistoryDrawer = async () => {
    if (!historyListEl) return;
    if (!ctx.activeEntryId || ctx.activeEntryId === 'new') {
      renderEmptyHistory();
      return;
    }
    try {
      const res = await apiRequest(`/api/entries/${encodeURIComponent(ctx.activeEntryId)}`, { method: 'GET' });
      if (!res.ok) return;
      const data = res.data;
      let revs: any[] = Array.isArray(data?.revisions) ? data.revisions : [];
      if (revs.length > 1) {
        const firstTs = String(revs[0]?.written_at ?? revs[0]?.created_at ?? revs[0]?.valid_from ?? '');
        const lastTs = String(
          revs[revs.length - 1]?.written_at ?? revs[revs.length - 1]?.created_at ?? revs[revs.length - 1]?.valid_from ?? ''
        );
        if (firstTs <= lastTs) revs = [...revs].reverse();
      }
      if (revs.length === 0) {
        renderEmptyHistory();
        return;
      }
      historyListEl.innerHTML = revs
        .map((rev, idx) => {
          const revId = String(rev.id ?? idx);
          const rawDate = String(rev.written_at ?? rev.created_at ?? rev.valid_from ?? '');
          const label = formatRevisionDate(rawDate);
          const excerpt = buildHistoryExcerpt(String(rev.body_md ?? ''));
          const statusHtml = idx === 0 ? '<span class="lp-history-current-label">Current</span>' : '';
          return `<a href="#rev-${revId}" data-c="Item" data-rev-index="${idx}" data-rev-id="${revId}" class="lp-history-card"${idx === 0 ? ' aria-current="true"' : ''}><div class="lp-history-card-head"><span class="lp-item-title">${label}</span>${statusHtml}</div><div class="lp-history-excerpt">${excerpt.replace(/</g, '&lt;')}</div></a>`;
        })
        .join('');
      historyListEl.querySelectorAll<HTMLAnchorElement>('[data-rev-index]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          const idx = Number(btn.getAttribute('data-rev-index'));
          const rev = revs[idx];
          if (!rev) return;
          historyListEl.querySelectorAll('[data-rev-index]').forEach((el) => el.removeAttribute('aria-current'));
          btn.setAttribute('aria-current', 'true');
          if (idx === 0) {
            exitRevisionPreview();
            return;
          }
          if (!viewingRevision) liveBodySnapshot = ctx.bodyInput?.value ?? '';
          const dateLabel = formatRevisionDate(String(rev.written_at ?? rev.created_at ?? rev.valid_from ?? ''));
          viewingRevision = {
            id: String(rev.id ?? idx),
            body_md: String(rev.body_md ?? ''),
            valid_from: rev.valid_from,
            temporal_level: rev.temporal_level,
            dateLabel,
          };
          if (ctx.bodyInput) {
            ctx.bodyInput.value = viewingRevision.body_md;
            ctx.bodyInput.readOnly = true;
          }
          if (ctx.titleInput) ctx.titleInput.readOnly = true;
          const pm = document.querySelector<HTMLElement>('#ref-tiptap-editor .ProseMirror');
          if (pm) pm.setAttribute('contenteditable', 'false');
          (window as any).__lp_set_editor_markdown?.(viewingRevision.body_md);
          if (historyBannerTextEl) historyBannerTextEl.textContent = `Viewing the version of ${dateLabel}`;
          if (historyBannerEl) {
            historyBannerEl.removeAttribute('hidden');
            historyBannerEl.classList.remove('lp-is-hidden');
          }
        });
      });
    } catch {
      // ignore
    }
  };

  historyBackBtn?.addEventListener('click', () => exitRevisionPreview());
  historyRestoreBtn?.addEventListener('click', async () => {
    if (!viewingRevision || !ctx.activeEntryId) return;
    const prevSnapshot = liveBodySnapshot;
    const targetRev = viewingRevision;
    try {
      const res = await apiRequest(`/api/entries/${encodeURIComponent(ctx.activeEntryId)}/revisions`, {
        method: 'POST',
        body: JSON.stringify({
          entry_id: ctx.activeEntryId,
          body_md: targetRev.body_md,
          valid_from: targetRev.valid_from || undefined,
          temporal_level: targetRev.temporal_level || 'exact',
        }),
      });
      if (!res.ok) {
        showToast({ message: 'Could not restore revision.', tone: 'danger' });
        return;
      }
      liveBodySnapshot = targetRev.body_md;
      exitRevisionPreview();
      await loadHistoryDrawer();
      showToast({
        message: 'Version restored',
        tone: 'success',
        durationMs: 6000,
        actionLabel: EDITOR_STRINGS.actions.undo,
        onAction: async () => {
          await apiRequest(`/api/entries/${encodeURIComponent(ctx.activeEntryId)}/revisions`, {
            method: 'POST',
            body: JSON.stringify({ entry_id: ctx.activeEntryId, body_md: prevSnapshot }),
          });
          liveBodySnapshot = prevSnapshot;
          if (ctx.bodyInput) ctx.bodyInput.value = prevSnapshot;
          (window as any).__lp_set_editor_markdown?.(prevSnapshot);
          await loadHistoryDrawer();
          showToast({ message: EDITOR_STRINGS.feedback.restored, tone: 'neutral' });
        },
      });
    } catch {
      showToast({ message: 'Could not restore revision.', tone: 'danger' });
    }
  });

  const toggleDrawer = (drawer: HTMLElement | null, btn: HTMLElement | null, open: boolean) => {
    if (!drawer) return;
    if (open) {
      drawer.removeAttribute('hidden');
      void loadHistoryDrawer();
    } else {
      drawer.setAttribute('hidden', '');
    }
    btn?.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn?.setAttribute('aria-pressed', open ? 'true' : 'false');
  };

  historyToggleBtn?.addEventListener('click', () => {
    const isOpen = entriesDrawer ? !entriesDrawer.hasAttribute('hidden') : false;
    toggleDrawer(entriesDrawer, historyToggleBtn, !isOpen);
  });

  historyCloseBtn?.addEventListener('click', () => {
    toggleDrawer(entriesDrawer, historyToggleBtn, false);
    historyToggleBtn?.focus();
  });

  if (new URLSearchParams(window.location.search).get('panel') === 'history' && historyToggleBtn) {
    toggleDrawer(entriesDrawer, historyToggleBtn, true);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (entriesDrawer && !entriesDrawer.hasAttribute('hidden')) {
      toggleDrawer(entriesDrawer, historyToggleBtn, false);
      historyToggleBtn?.focus();
    }
  });

  return { loadHistoryDrawer };
}
