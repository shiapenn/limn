import { resolveEntrySection } from '@limn/core/sections';
import { EDITOR_STRINGS } from '../../strings/admin/editor.js';
import { attachModalController } from '../containers.js';
import { apiRequest } from './api-request.js';
import type { EditorContext, Visibility } from './editor-context.js';
import { showToast } from './toast.js';

export interface EditorPublishDeps {
  buildPayload: (vis: Visibility) => Record<string, unknown>;
  persistEntry: (vis: Visibility) => Promise<{ ok: boolean; error?: string }>;
  onDraftPersisted: () => void;
}

export interface EditorPublishController {
  openPublishPreFlight: (triggerEl?: HTMLElement | null) => Promise<void>;
}

interface MatchWarning {
  type?: string;
  match?: string;
  index?: number;
}

function maskSensitiveSnippet(raw: string): string {
  const s = (raw || '').trim();
  if (s.length <= 4) return '****';
  if (s.length <= 8) return `${s.slice(0, 2)}****`;
  return `${s.slice(0, 4)}…${s.slice(-2)}`;
}

export function initEditorPublish(
  ctx: EditorContext,
  deps: EditorPublishDeps
): EditorPublishController {
  const publishDlgEl = document.getElementById('ref-publish-dialog');
  const publishCtrl = publishDlgEl
    ? attachModalController(publishDlgEl, {
        onOpen: ctx.hideStatusLineForModal,
        onClose: ctx.restoreStatusLineAfterModal,
      })
    : null;

  const renderPublishMatches = (warnings: MatchWarning[], bodyText: string) => {
    const matchesList = document.getElementById('ref-publish-matches');
    if (!matchesList) return;
    matchesList.innerHTML = '';
    if (!warnings || warnings.length === 0) {
      matchesList.setAttribute('hidden', '');
      return;
    }
    matchesList.removeAttribute('hidden');
    warnings.forEach((w) => {
      const li = document.createElement('li');
      li.className = 'lp-publish-match-item';
      const typeLabel = w.type || 'sensitive';
      const snippet = maskSensitiveSnippet(w.match || '');
      const pos = typeof w.index === 'number' ? w.index : 0;
      const meta = document.createElement('span');
      meta.className = 'lp-publish-match-meta';
      meta.textContent = `${typeLabel} · ${snippet} · pos ${pos}`;
      const jumpBtn = document.createElement('button');
      jumpBtn.type = 'button';
      jumpBtn.className = 'lp-publish-match-link';
      jumpBtn.textContent = EDITOR_STRINGS.publishDialog.jumpToMatch;
      jumpBtn.addEventListener('click', () => {
        publishCtrl?.close();
        if (ctx.bodyInput) {
          ctx.bodyInput.focus();
          const len = (w.match || '').length;
          if (typeof ctx.bodyInput.setSelectionRange === 'function' && pos <= bodyText.length) {
            ctx.bodyInput.setSelectionRange(pos, Math.min(bodyText.length, pos + len));
          }
        }
      });
      li.appendChild(meta);
      li.appendChild(jumpBtn);
      matchesList.appendChild(li);
    });
  };

  let checkTimer = 0;
  const openPublishPreFlight = async (triggerEl?: HTMLElement | null) => {
    if (!publishCtrl || !publishDlgEl) return;
    const statusEl = document.getElementById('ref-publish-dialog-status');
    const matchesList = document.getElementById('ref-publish-matches');
    const ndaStep = document.getElementById('ref-publish-nda-step');
    const ndaCheck = document.getElementById('ref-publish-nda-check') as HTMLInputElement | null;
    const nextHeading = document.getElementById('ref-publish-next-heading');
    const sectionTargetEl = document.getElementById('ref-publish-section-target');
    if (sectionTargetEl) {
      const effectiveSlug =
        ctx.slugInput?.value?.trim() ||
        (ctx.titleInput?.value || '')
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') ||
        'untitled-entry';
      const resolved = resolveEntrySection(ctx.profileInput?.value, { slug: effectiveSlug });
      sectionTargetEl.textContent = `Publishes to ${resolved.label} at ${resolved.url}`;
    }
    const confirmBtn = document.getElementById('ref-publish-confirm');
    const bodyText = ctx.bodyInput?.value ?? '';

    if (checkTimer) window.clearTimeout(checkTimer);
    if (ndaCheck) ndaCheck.checked = false;
    if (matchesList) {
      matchesList.innerHTML = '';
      matchesList.setAttribute('hidden', '');
    }
    ndaStep?.setAttribute('hidden', '');
    if (nextHeading) nextHeading.textContent = `2. ${EDITOR_STRINGS.publishDialog.nextTitle}`;
    if (statusEl) statusEl.textContent = EDITOR_STRINGS.publishDialog.checking;
    if (confirmBtn) {
      confirmBtn.setAttribute('data-loading', 'true');
      confirmBtn.setAttribute('aria-disabled', 'true');
      confirmBtn.innerHTML = `<svg class="lp-icon lp-icon-spin" width="16" height="16" aria-hidden="true"><use href="#lp-icon-loader-circle"></use></svg><span>${EDITOR_STRINGS.publishDialog.confirm}</span>`;
    }
    publishCtrl.open(triggerEl);

    const finishScanUi = (hasSensitive: boolean, warnings: MatchWarning[] = []) => {
      if (statusEl) {
        statusEl.textContent = hasSensitive ? EDITOR_STRINGS.publishDialog.matched : EDITOR_STRINGS.publishDialog.clean;
      }
      renderPublishMatches(hasSensitive ? warnings : [], bodyText);
      if (ndaStep && nextHeading) {
        if (hasSensitive) {
          ndaStep.removeAttribute('hidden');
          nextHeading.textContent = `3. ${EDITOR_STRINGS.publishDialog.nextTitle}`;
        } else {
          ndaStep.setAttribute('hidden', '');
          nextHeading.textContent = `2. ${EDITOR_STRINGS.publishDialog.nextTitle}`;
        }
      }
      if (confirmBtn) {
        confirmBtn.removeAttribute('data-loading');
        confirmBtn.removeAttribute('aria-disabled');
        confirmBtn.textContent = EDITOR_STRINGS.publishDialog.confirm;
      }
    };

    if (ctx.isFixtureMode) {
      const m = /confidential|secret|nda|password|api[_ -]?key/i.exec(bodyText);
      const fixtureWarnings: MatchWarning[] = m ? [{ type: 'secret', match: m[0], index: m.index }] : [];
      checkTimer = window.setTimeout(() => finishScanUi(Boolean(m), fixtureWarnings), 220);
      return;
    }

    if (ctx.isNewEntry || !ctx.activeEntryId || ctx.activeEntryId === 'new' || ctx.isDirty) {
      const saved = await deps.persistEntry('draft');
      if (saved.ok) {
        deps.onDraftPersisted();
      }
    }
    const scanEntryId =
      ctx.isNewEntry || !ctx.activeEntryId || ctx.activeEntryId === 'new' ? 'draft' : ctx.activeEntryId;
    const scanRes = await apiRequest<{ redactionPreviewToken?: string; warnings?: MatchWarning[]; clean?: boolean }>(
      '/api/entries/redaction-preview',
      {
        method: 'POST',
        body: JSON.stringify({ entryId: scanEntryId, text: bodyText }),
      }
    );
    ctx.previewToken = scanRes.data?.redactionPreviewToken ?? '';
    const warnings = Array.isArray(scanRes.data?.warnings) ? scanRes.data.warnings : [];
    const hasSensitive = Boolean(warnings.length > 0 || scanRes.data?.clean === false);
    finishScanUi(hasSensitive, warnings);
  };

  ctx.publishBtn?.addEventListener('click', () => openPublishPreFlight(ctx.publishBtn));

  document.getElementById('ref-publish-confirm')?.addEventListener('click', async () => {
    const confirmBtn = document.getElementById('ref-publish-confirm');
    if (confirmBtn?.getAttribute('aria-disabled') === 'true') return;
    const ndaStep = document.getElementById('ref-publish-nda-step');
    const ndaCheck = document.getElementById('ref-publish-nda-check') as HTMLInputElement | null;
    if (ndaStep && !ndaStep.hasAttribute('hidden') && !ndaCheck?.checked) {
      const dlgStatus = document.getElementById('ref-publish-dialog-status');
      if (dlgStatus) dlgStatus.textContent = EDITOR_STRINGS.publishDialog.blocked;
      return;
    }
    const priorVis = (ctx.formEl?.getAttribute('data-visibility') as Visibility) ?? 'draft';

    if (!ctx.isFixtureMode) {
      const payload = {
        ...deps.buildPayload('public'),
        redactionPreviewToken: ctx.previewToken,
        nda_confirmed: Boolean(ndaCheck?.checked),
      };
      if (ctx.isNewEntry || !ctx.activeEntryId || ctx.activeEntryId === 'new') {
        const createRes = await apiRequest<{ entry?: { id: string } }>('/api/entries', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (!createRes.ok || !createRes.data?.entry?.id) {
          const dlgStatus = document.getElementById('ref-publish-dialog-status');
          if (dlgStatus) dlgStatus.textContent = ctx.formatApiError(createRes.status, createRes.data);
          return;
        }
        ctx.activeEntryId = createRes.data.entry.id;
        ctx.isNewEntry = false;
        ctx.formEl?.setAttribute('data-entry-id', ctx.activeEntryId);
        ctx.formEl?.setAttribute('data-is-new', 'false');
        const nextPath =
          window.location.pathname.startsWith('/admin/entries') && window.location.pathname !== '/admin/entries/editor'
            ? `/admin/entries/${encodeURIComponent(ctx.activeEntryId)}`
            : `/admin?entry=${encodeURIComponent(ctx.activeEntryId)}`;
        window.history.replaceState(null, '', nextPath);
      } else {
        const res = await apiRequest(`/api/entries/${encodeURIComponent(ctx.activeEntryId)}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const dlgStatus = document.getElementById('ref-publish-dialog-status');
          if (dlgStatus) dlgStatus.textContent = ctx.formatApiError(res.status, res.data);
          return;
        }
      }
      ctx.syncDirtyFlag(false);
      ctx.clearDraftBuffer();
    }

    ctx.statusHiddenByModal = false;
    publishCtrl?.close();
    ctx.applyVisibility('public');
    showToast({
      message: EDITOR_STRINGS.feedback.published,
      tone: 'success',
      durationMs: 6000,
      actionLabel: EDITOR_STRINGS.actions.undo,
      onAction: async () => {
        if (!ctx.isFixtureMode && ctx.activeEntryId) {
          await deps.persistEntry(priorVis);
        }
        ctx.applyVisibility(priorVis);
        showToast({ message: EDITOR_STRINGS.feedback.restored, tone: 'neutral' });
      },
    });
  });

  return { openPublishPreFlight };
}
