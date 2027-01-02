import { resolveEntrySection } from '@limn/core/sections';
import { EDITOR_STRINGS } from '../../strings/admin/editor.js';
import { attachModalController, updateStatusLine } from '../containers.js';
import { apiRequest } from './api-request.js';
import {
  autoGrowTextarea,
  DRAFT_BUFFER_KEY,
  setFieldError,
  slugifyTitle,
  toApiVisibility,
  type BuildMeta,
  type EditorContext,
  type Visibility,
} from './editor-context.js';
import { initEditorPublish } from './editor-publish.js';
import { showToast } from './toast.js';

export interface EditorSaveDeps {
  validateBuildFields: () => boolean;
  readBuildMeta: () => BuildMeta;
  refreshHistory?: () => Promise<void> | void;
}

export interface EditorSaveController {
  persistEntry: (vis: Visibility) => Promise<{ ok: boolean; error?: string }>;
  openPublishPreFlight: (triggerEl?: HTMLElement | null) => Promise<void>;
}

export function initEditorSave(ctx: EditorContext, deps: EditorSaveDeps): EditorSaveController {
  const restoreSnapshotFields = (syncTiptap: boolean) => {
    const { titleInput, bodyInput, slugInput, dateInput, temporalInput, profileInput, headingEl, initialSnapshot } = ctx;
    if (titleInput) {
      titleInput.value = initialSnapshot.title;
      if (headingEl) headingEl.textContent = initialSnapshot.title.trim() || EDITOR_STRINGS.sidebar.untitled;
    }
    if (bodyInput) {
      bodyInput.value = initialSnapshot.body;
      if (syncTiptap) ctx.tiptapCtrl?.setMarkdown(initialSnapshot.body);
      autoGrowTextarea(bodyInput);
    }
    if (slugInput) slugInput.value = initialSnapshot.slug;
    if (dateInput) dateInput.value = initialSnapshot.date;
    if (temporalInput) temporalInput.value = initialSnapshot.temporal;
    if (profileInput) profileInput.value = initialSnapshot.profile;
    ctx.syncDirtyFlag(false);
  };

  // Restore draft buffer on boot if matching current entry (UX-96)
  if (!ctx.isFixtureMode && ctx.formEl) {
    try {
      const raw = localStorage.getItem(DRAFT_BUFFER_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        const currentId = ctx.activeEntryId || 'new';
        if (data && data.entryId === currentId && (data.title || data.body)) {
          if (ctx.titleInput && typeof data.title === 'string') {
            ctx.titleInput.value = data.title;
            if (ctx.headingEl) ctx.headingEl.textContent = data.title.trim() || EDITOR_STRINGS.sidebar.untitled;
          }
          if (ctx.bodyInput && typeof data.body === 'string') {
            ctx.bodyInput.value = data.body;
            ctx.tiptapCtrl?.setMarkdown(data.body);
          }
          if (ctx.slugInput && typeof data.slug === 'string') ctx.slugInput.value = data.slug;
          if (ctx.dateInput && typeof data.date === 'string') ctx.dateInput.value = data.date;
          if (ctx.temporalInput && typeof data.temporal === 'string') ctx.temporalInput.value = data.temporal;
          if (ctx.profileInput && typeof data.profile === 'string') ctx.profileInput.value = data.profile;
          ctx.syncDirtyFlag(true);
          showToast({
            id: 'draft-restore-toast',
            message: 'Restored unsaved draft from local buffer.',
            tone: 'neutral',
            actionLabel: 'Discard',
            actionId: 'btn-discard-draft-buffer-toast',
            onAction: () => {
              ctx.clearDraftBuffer();
              restoreSnapshotFields(true);
            },
          });
        }
      }
    } catch {
      // Ignore malformed buffer
    }
  }

  document.getElementById('btn-discard-draft-buffer')?.addEventListener('click', () => {
    ctx.clearDraftBuffer();
    restoreSnapshotFields(false);
  });

  window.addEventListener('beforeunload', (event) => {
    if (ctx.isDirty) {
      event.preventDefault();
      event.returnValue = 'You have unsaved draft writing. Are you sure you want to leave?';
    }
  });

  document.addEventListener('click', (event) => {
    if (!ctx.isDirty) return;
    const target = (event.target as Element | null)?.closest('a[href]') as HTMLAnchorElement | null;
    if (!target || target.target === '_blank' || target.hasAttribute('download')) return;
    const href = target.getAttribute('href') || '';
    if (!href || href.startsWith('#')) return;
    if (!window.confirm('You have unsaved draft writing. Are you sure you want to leave?')) {
      event.preventDefault();
    }
  });

  const offlineBanner = document.getElementById('admin-offline-banner');
  const syncOfflineBanner = () => {
    if (!offlineBanner) return;
    if (navigator.onLine) offlineBanner.setAttribute('hidden', '');
    else offlineBanner.removeAttribute('hidden');
  };
  window.addEventListener('offline', () => offlineBanner?.removeAttribute('hidden'));
  window.addEventListener('online', () => offlineBanner?.setAttribute('hidden', ''));
  syncOfflineBanner();

  ctx.titleInput?.addEventListener('input', () => {
    ctx.markDirty();
    const val = ctx.titleInput?.value.trim() ?? '';
    if (ctx.headingEl) ctx.headingEl.textContent = val || EDITOR_STRINGS.sidebar.untitled;
    const rowTitle = ctx.getActiveRowTitle();
    if (rowTitle) rowTitle.textContent = val || EDITOR_STRINGS.sidebar.untitled;
    if (val) setFieldError(ctx.titleInput, null);
  });
  ctx.bodyInput?.addEventListener('input', () => {
    ctx.markDirty();
    ctx.previewToken = '';
  });
  ctx.slugInput?.addEventListener('input', ctx.markDirty);

  const buildPayload = (vis: Visibility) => {
    const title = ctx.titleInput?.value.replace(/\u2011/g, '-').trim() ?? '';
    const slug = ctx.slugInput?.value.trim() || slugifyTitle(title);
    if (ctx.slugInput && !ctx.slugInput.value.trim()) ctx.slugInput.value = slug;
    const rawDate = ctx.dateInput?.value || new Date().toISOString().slice(0, 10);
    const validFrom = rawDate.includes('T') ? rawDate : `${rawDate}T00:00:00.000Z`;
    const profile = ctx.profileInput?.value ?? 'freeform';
    const bodyMd = (ctx.bodyInput?.value ?? '').trim() || title || 'Untitled draft';
    const isBuild = resolveEntrySection(profile).id === 'build';
    return {
      title,
      slug,
      body_md: bodyMd,
      profile,
      view: profile === 'freeform' || isBuild ? 'article' : 'structured',
      visibility: toApiVisibility(vis),
      temporal_level: ctx.temporalInput?.value ?? 'exact',
      valid_from: validFrom,
      ...(isBuild ? { build_meta: deps.readBuildMeta() } : {}),
    };
  };

  let previousBody = ctx.bodyInput?.value ?? '';

  const persistEntry = async (vis: Visibility): Promise<{ ok: boolean; error?: string }> => {
    if (!deps.validateBuildFields()) {
      return { ok: false, error: 'Enter valid http:// or https:// URLs for Build buttons.' };
    }
    const payload = buildPayload(vis);
    if (ctx.isNewEntry || !ctx.activeEntryId || ctx.activeEntryId === 'new') {
      const res = await apiRequest<{ entry?: { id: string } }>('/api/entries', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok || !res.data?.entry?.id) {
        return { ok: false, error: ctx.formatApiError(res.status, res.data) };
      }
      ctx.activeEntryId = res.data.entry.id;
      ctx.isNewEntry = false;
      ctx.formEl?.setAttribute('data-entry-id', ctx.activeEntryId);
      ctx.formEl?.setAttribute('data-is-new', 'false');
      const nextPath =
        window.location.pathname.startsWith('/admin/entries') && window.location.pathname !== '/admin/entries/editor'
          ? `/admin/entries/${encodeURIComponent(ctx.activeEntryId)}`
          : `/admin?entry=${encodeURIComponent(ctx.activeEntryId)}`;
      window.history.replaceState(null, '', nextPath);
      await deps.refreshHistory?.();
      return { ok: true };
    }
    const res = await apiRequest(`/api/entries/${encodeURIComponent(ctx.activeEntryId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return { ok: false, error: ctx.formatApiError(res.status, res.data) };
    }
    if ((ctx.bodyInput?.value ?? '') !== previousBody && payload.body_md) {
      const revRes = await apiRequest(`/api/entries/${encodeURIComponent(ctx.activeEntryId)}/revisions`, {
        method: 'POST',
        body: JSON.stringify({
          entry_id: ctx.activeEntryId,
          body_md: payload.body_md,
          valid_from: payload.valid_from,
          temporal_level: payload.temporal_level,
        }),
      });
      if (!revRes.ok) {
        return { ok: false, error: ctx.formatApiError(revRes.status, revRes.data) };
      }
    }
    await deps.refreshHistory?.();
    return { ok: true };
  };

  // Save action
  ctx.saveBtn?.addEventListener('click', async () => {
    if (!ctx.isDirty) {
      showToast({ message: EDITOR_STRINGS.feedback.noChangesToSave, tone: 'neutral' });
      return;
    }
    const title = ctx.titleInput?.value.replace(/\u2011/g, '-').trim() ?? '';
    if (!title) {
      setFieldError(ctx.titleInput, EDITOR_STRINGS.fields.titleError);
      if (ctx.statusLineEl) {
        updateStatusLine(ctx.statusLineEl, { message: EDITOR_STRINGS.feedback.errorTitleRequired, tone: 'danger' });
      }
      ctx.titleInput?.focus();
      return;
    }
    setFieldError(ctx.titleInput, null);
    const vis = (ctx.formEl?.getAttribute('data-visibility') as Visibility) ?? 'draft';
    const snapshot = previousBody;

    if (!ctx.isFixtureMode) {
      const res = await persistEntry(vis);
      if (!res.ok) {
        showToast({ message: res.error || EDITOR_STRINGS.feedback.saveFailed, tone: 'danger' });
        return;
      }
    }

    previousBody = ctx.bodyInput?.value ?? '';
    ctx.syncDirtyFlag(false);
    ctx.clearDraftBuffer();
    const detailsLineEl = document.getElementById('ref-details-line');
    if (detailsLineEl) {
      const nowTime = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      const baseMeta = (detailsLineEl.textContent || '').replace(/\s*·\s*(?:Unsaved changes|Saved \d{2}:\d{2})$/, '');
      detailsLineEl.textContent = `${baseMeta} · Saved ${nowTime}`;
    }
    showToast({
      message: vis === 'draft' ? 'Draft saved' : EDITOR_STRINGS.feedback.savedChanges,
      tone: 'success',
      durationMs: 6000,
      actionLabel: EDITOR_STRINGS.actions.undo,
      onAction: async () => {
        if (ctx.bodyInput) {
          ctx.bodyInput.value = snapshot;
          autoGrowTextarea(ctx.bodyInput);
        }
        (window as any).__lp_set_editor_markdown?.(snapshot);
        if (!ctx.isFixtureMode && ctx.activeEntryId) {
          await persistEntry(vis);
        }
        showToast({ message: EDITOR_STRINGS.feedback.restored, tone: 'neutral' });
      },
    });
  });

  const { openPublishPreFlight } = initEditorPublish(ctx, {
    buildPayload,
    persistEntry,
    onDraftPersisted: () => {
      previousBody = ctx.bodyInput?.value ?? '';
      ctx.syncDirtyFlag(false);
      ctx.clearDraftBuffer();
    },
  });

  // Delete dialog
  const deleteDlgEl = document.getElementById('ref-delete-dialog');
  const deleteCtrl = deleteDlgEl
    ? attachModalController(deleteDlgEl, {
        onOpen: ctx.hideStatusLineForModal,
        onClose: ctx.restoreStatusLineAfterModal,
      })
    : null;

  document.getElementById('ref-btn-delete')?.addEventListener('click', () => {
    deleteCtrl?.open(document.getElementById('ref-btn-delete'));
  });
  document.getElementById('ref-btn-more')?.addEventListener('click', () => {
    deleteCtrl?.open(document.getElementById('ref-btn-more'));
  });

  document.getElementById('ref-delete-confirm')?.addEventListener('click', async () => {
    deleteCtrl?.close();
    if (!ctx.isFixtureMode && ctx.activeEntryId && ctx.activeEntryId !== 'new') {
      const res = await apiRequest(`/api/entries/${encodeURIComponent(ctx.activeEntryId)}`, { method: 'DELETE' });
      if (res.ok) {
        window.location.href =
          window.location.pathname.startsWith('/admin/entries') && window.location.pathname !== '/admin/entries/editor'
            ? '/admin/entries'
            : '/admin';
        return;
      }
    }
    const activeRow = ctx.activeEntryId
      ? document.querySelector<HTMLElement>(`[data-entry-row="${ctx.activeEntryId}"]`)?.closest('li')
      : null;
    const countBadge = document.getElementById('ref-entries-count');
    const prevCount = parseInt(countBadge?.textContent ?? '1', 10) || 1;
    if (activeRow) activeRow.setAttribute('hidden', '');
    if (countBadge) countBadge.textContent = String(Math.max(0, prevCount - 1));
    showToast({
      message: EDITOR_STRINGS.feedback.deleted,
      tone: 'neutral',
      durationMs: 6000,
      actionLabel: EDITOR_STRINGS.actions.undo,
      onAction: () => {
        if (activeRow) activeRow.removeAttribute('hidden');
        if (countBadge) countBadge.textContent = String(prevCount);
        showToast({ message: EDITOR_STRINGS.feedback.restored, tone: 'neutral' });
      },
    });
  });

  return { persistEntry, openPublishPreFlight };
}
