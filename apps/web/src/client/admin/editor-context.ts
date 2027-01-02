import { EDITOR_STRINGS } from '../../strings/admin/editor.js';
import type { MountedTiptapController } from './tiptap-editor.js';

export type Visibility = 'draft' | 'unlisted' | 'public';

export interface InitialSnapshot {
  title: string;
  body: string;
  slug: string;
  date: string;
  temporal: string;
  profile: string;
}

export interface BuildMeta {
  cover: { kind: string; uri: string; alt: string } | null;
  primaryCta: { label: string; url: string } | null;
  secondaryCta: { label: string; url: string } | null;
}

export const DRAFT_BUFFER_KEY = 'lp_draft_buffer_active';

export function toApiVisibility(vis: Visibility): 'private' | 'unlisted' | 'public' {
  return vis === 'draft' ? 'private' : vis;
}

export function slugifyTitle(text: string): string {
  return (
    (text || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'untitled-entry'
  );
}

export function autoGrowTextarea(_ta: HTMLTextAreaElement): void {
  // Auto-sizing handled by CSS field-sizing: content without inline styles
}

export function setFieldError(input: HTMLElement | null, message: string | null): void {
  if (!input) return;
  const field = input.closest('.lp-field, .lp-editor-title-wrap');
  if (!field) return;
  const errId = `${input.id}-error`;
  let errEl = document.getElementById(errId);
  if (message) {
    field.classList.add('lp-field-has-error');
    input.setAttribute('aria-invalid', 'true');
    if (!errEl) {
      errEl = document.createElement('p');
      errEl.id = errId;
      errEl.className = 'lp-field-error';
      field.appendChild(errEl);
    }
    errEl.classList.remove('lp-is-hidden');
    errEl.textContent = message;
  } else {
    field.classList.remove('lp-field-has-error');
    input.removeAttribute('aria-invalid');
    if (errEl) {
      errEl.textContent = '';
      errEl.classList.add('lp-is-hidden');
    }
  }
}

export function escapeHtml(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface EditorContext {
  readonly isFixtureMode: boolean;
  readonly formEl: HTMLElement | null;
  readonly statusLineEl: HTMLElement | null;
  readonly saveBtn: HTMLElement | null;
  readonly publishBtn: HTMLElement | null;
  readonly titleInput: HTMLInputElement | null;
  readonly bodyInput: HTMLTextAreaElement | null;
  readonly slugInput: HTMLInputElement | null;
  readonly dateInput: HTMLInputElement | null;
  readonly temporalInput: HTMLSelectElement | null;
  readonly profileInput: HTMLSelectElement | null;
  readonly headingEl: HTMLElement | null;
  readonly initialSnapshot: InitialSnapshot;
  activeEntryId: string;
  isNewEntry: boolean;
  previewToken: string;
  isDirty: boolean;
  statusHiddenByModal: boolean;
  tiptapCtrl: MountedTiptapController | null;
  formatApiError: (status: number, data: any) => string;
  getActiveRowBadge: () => Element | null;
  getActiveRowTitle: () => Element | null;
  applyVisibility: (vis: Visibility) => void;
  syncDirtyFlag: (dirty: boolean) => void;
  writeDraftBuffer: () => void;
  clearDraftBuffer: () => void;
  markDirty: () => void;
  hideStatusLineForModal: () => void;
  restoreStatusLineAfterModal: () => void;
}

export function createEditorContext(options: {
  isFixtureMode: boolean;
  formatApiError: (status: number, data: any) => string;
}): EditorContext {
  const formEl = document.getElementById('ref-editor-form');
  const statusLineEl = document.getElementById('ref-status-line');
  const saveBtn = document.getElementById('ref-btn-save');
  const publishBtn = document.getElementById('ref-btn-publish');
  const titleInput = document.getElementById('ref-field-title') as HTMLInputElement | null;
  const bodyInput = document.getElementById('ref-field-body') as HTMLTextAreaElement | null;
  const slugInput = document.getElementById('ref-field-slug') as HTMLInputElement | null;
  const dateInput = document.getElementById('ref-field-date') as HTMLInputElement | null;
  const temporalInput = document.getElementById('ref-field-temporal') as HTMLSelectElement | null;
  const profileInput = document.getElementById('ref-field-profile') as HTMLSelectElement | null;
  const headingEl = document.getElementById('ref-editor-heading');

  const isNewEntry = formEl?.getAttribute('data-is-new') === 'true';
  // D-EDITOR-2(c): Save is never disabled for a hidden reason; track dirty state instead
  const initialSnapshot: InitialSnapshot = {
    title: titleInput?.value ?? '',
    body: bodyInput?.value ?? '',
    slug: slugInput?.value ?? '',
    date: dateInput?.value ?? '',
    temporal: temporalInput?.value ?? 'exact',
    profile: profileInput?.value ?? 'freeform',
  };

  let draftBufferTimer: number | undefined;

  const ctx: EditorContext = {
    isFixtureMode: options.isFixtureMode,
    formEl,
    statusLineEl,
    saveBtn,
    publishBtn,
    titleInput,
    bodyInput,
    slugInput,
    dateInput,
    temporalInput,
    profileInput,
    headingEl,
    initialSnapshot,
    activeEntryId: formEl?.getAttribute('data-entry-id') ?? '',
    isNewEntry,
    previewToken: '',
    isDirty: isNewEntry || (titleInput ? titleInput.value.trim().length === 0 : false),
    statusHiddenByModal: false,
    tiptapCtrl: null,
    formatApiError: options.formatApiError,

    getActiveRowBadge: () =>
      ctx.activeEntryId ? document.querySelector(`[data-entry-row="${ctx.activeEntryId}"] .lp-badge`) : null,

    getActiveRowTitle: () =>
      ctx.activeEntryId ? document.querySelector(`[data-entry-row="${ctx.activeEntryId}"] .lp-entry-list-title`) : null,

    applyVisibility: (vis: Visibility) => {
      formEl?.setAttribute('data-visibility', vis);
      const label = EDITOR_STRINGS.states[vis];
      const badgeCls =
        vis === 'public'
          ? 'lp-badge lp-badge-ok'
          : vis === 'unlisted'
            ? 'lp-badge lp-badge-warn'
            : 'lp-badge lp-badge-neutral';
      const rowBadge = ctx.getActiveRowBadge();
      if (rowBadge) {
        rowBadge.textContent = label;
        rowBadge.className = badgeCls;
      }
      if (saveBtn) {
        const span = saveBtn.querySelector('span');
        const nextText = vis === 'draft' ? EDITOR_STRINGS.actions.saveDraft : EDITOR_STRINGS.actions.saveChanges;
        if (span) span.textContent = nextText;
        else saveBtn.textContent = nextText;
      }
      document.querySelectorAll<HTMLInputElement>('input[name="ref-visibility-choice"]').forEach((radio) => {
        radio.checked = radio.value === vis;
      });
      const publishWrap = document.getElementById('ref-publish-wrap');
      if (vis === 'draft') {
        publishWrap?.classList.remove('lp-is-hidden');
        publishBtn?.classList.remove('lp-is-hidden');
      } else {
        publishWrap?.classList.add('lp-is-hidden');
        publishBtn?.classList.add('lp-is-hidden');
      }
    },

    syncDirtyFlag: (dirty: boolean) => {
      ctx.isDirty = dirty;
      (window as any).__lp_is_dirty = dirty;
    },

    writeDraftBuffer: () => {
      if (!formEl) return;
      const titleVal = titleInput?.value ?? '';
      const bodyVal = bodyInput?.value ?? '';
      if (!titleVal.trim() && !bodyVal.trim()) return;
      try {
        localStorage.setItem(
          DRAFT_BUFFER_KEY,
          JSON.stringify({
            entryId: ctx.activeEntryId || 'new',
            title: titleVal,
            body: bodyVal,
            slug: slugInput?.value ?? '',
            date: dateInput?.value ?? '',
            temporal: temporalInput?.value ?? 'exact',
            profile: profileInput?.value ?? 'freeform',
            timestamp: Date.now(),
          })
        );
      } catch {
        // Ignore storage errors
      }
    },

    clearDraftBuffer: () => {
      if (draftBufferTimer !== undefined) {
        window.clearTimeout(draftBufferTimer);
        draftBufferTimer = undefined;
      }
      try {
        localStorage.removeItem(DRAFT_BUFFER_KEY);
      } catch {
        // Ignore storage errors
      }
      document.getElementById('draft-restore-notice')?.setAttribute('hidden', '');
    },

    markDirty: () => {
      ctx.syncDirtyFlag(true);
      if (draftBufferTimer !== undefined) window.clearTimeout(draftBufferTimer);
      draftBufferTimer = window.setTimeout(ctx.writeDraftBuffer, 200);
    },

    // Hide status line while a modal dialog is open so only one message place is active (UX-98)
    hideStatusLineForModal: () => {
      if (statusLineEl && !statusLineEl.hasAttribute('hidden') && statusLineEl.textContent?.trim()) {
        statusLineEl.setAttribute('hidden', '');
        ctx.statusHiddenByModal = true;
      }
    },

    restoreStatusLineAfterModal: () => {
      if (ctx.statusHiddenByModal && statusLineEl && statusLineEl.textContent?.trim()) {
        statusLineEl.removeAttribute('hidden');
      }
      ctx.statusHiddenByModal = false;
    },
  };

  return ctx;
}
