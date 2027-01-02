import { initDismissibleNotices } from '../containers.js';
import { EDITOR_STRINGS } from '../../strings/admin/editor.js';
import { formatActionableError } from '../../strings/formatters.js';
// Attaches X-CSRF-Token with automatic hydration + single retry on CSRF 403 (V69)
import { apiRequest } from './api-request.js';
import { autoGrowTextarea, createEditorContext } from './editor-context.js';
import { initEditorHistory } from './editor-history.js';
import { initEditorMedia } from './editor-media.js';
import { initEditorSave } from './editor-save.js';
import { initEditorSettings, type EditorSettingsController } from './editor-settings.js';
import { initEditorStructure } from './editor-structure.js';
import {
  convertToPlainText,
  insertButtonBlock,
  mountTiptapEditor,
  type MountedTiptapController,
} from './tiptap-editor.js';

// Keep ISO date tokens unbreakable in the title textarea using non-breaking hyphens (U+2011)
function protectDateTokens(s: string): string {
  return s.replace(/(\d{4})-(\d{2})-(\d{2})/g, '$1\u2011$2\u2011$3');
}

function formatApiError(status: number, data: any): string {
  return formatActionableError({
    status,
    message: data?.error || data?.message,
    action: 'save this entry',
  });
}

function initFormattingToolbar(tiptapCtrl: MountedTiptapController | null): void {
  const fmtText = document.getElementById('ref-fmt-text');
  const fmtH1 = document.getElementById('ref-fmt-h1');
  const fmtH2 = document.getElementById('ref-fmt-h2');
  const fmtH3 = document.getElementById('ref-fmt-h3');
  const fmtBullet = document.getElementById('ref-fmt-bullet');
  const fmtOrdered = document.getElementById('ref-fmt-ordered');
  const fmtQuote = document.getElementById('ref-fmt-quote');
  const fmtCode = document.getElementById('ref-fmt-code');
  const fmtColumns = document.getElementById('ref-fmt-columns');
  const fmtButton = document.getElementById('ref-fmt-button');
  const sourceToggleBtn = document.getElementById('ref-btn-source-toggle');

  for (const btn of [
    fmtText,
    fmtH1,
    fmtH2,
    fmtH3,
    fmtBullet,
    fmtOrdered,
    fmtQuote,
    fmtCode,
    fmtColumns,
    fmtButton,
  ]) {
    btn?.addEventListener('mousedown', (e) => e.preventDefault());
  }
  fmtText?.addEventListener('click', () => {
    if (tiptapCtrl) convertToPlainText(tiptapCtrl.editor);
  });
  fmtH1?.addEventListener('click', () => tiptapCtrl?.editor.chain().focus().toggleHeading({ level: 1 }).run());
  fmtH2?.addEventListener('click', () => tiptapCtrl?.editor.chain().focus().toggleHeading({ level: 2 }).run());
  fmtH3?.addEventListener('click', () => tiptapCtrl?.editor.chain().focus().toggleHeading({ level: 3 }).run());
  fmtBullet?.addEventListener('click', () => tiptapCtrl?.editor.chain().focus().toggleBulletList().run());
  fmtOrdered?.addEventListener('click', () => tiptapCtrl?.editor.chain().focus().toggleOrderedList().run());
  fmtQuote?.addEventListener('click', () => tiptapCtrl?.editor.chain().focus().toggleBlockquote().run());
  fmtCode?.addEventListener('click', () => tiptapCtrl?.editor.chain().focus().toggleCodeBlock().run());
  fmtColumns?.addEventListener('click', () =>
    tiptapCtrl?.editor
      .chain()
      .focus()
      .insertContent({
        type: 'columns',
        attrs: { cols: 2 },
        content: [
          { type: 'column', content: [{ type: 'paragraph' }] },
          { type: 'column', content: [{ type: 'paragraph' }] },
        ],
      })
      .run()
  );
  fmtButton?.addEventListener('click', () => {
    if (tiptapCtrl) insertButtonBlock(tiptapCtrl.editor);
  });
  sourceToggleBtn?.addEventListener('click', () => {
    if (!tiptapCtrl) return;
    const next = !tiptapCtrl.isSourceMode();
    tiptapCtrl.setSourceMode(next);
    sourceToggleBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
  });
}

function initStickyAndViewportChrome(): void {
  // V117: Single 1px hairline under sticky stack only while content is scrolled beneath it
  const stickyToolbarEl = document.querySelector<HTMLElement>('.lp-editor-toolbar-sticky');
  const syncStickyHairline = () => {
    if (!stickyToolbarEl) return;
    if (window.scrollY > 4) stickyToolbarEl.setAttribute('data-scrolled', 'true');
    else stickyToolbarEl.removeAttribute('data-scrolled');
  };
  window.addEventListener('scroll', syncStickyHairline, { passive: true });
  syncStickyHairline();

  // Dock formatting bar above virtual keyboard on mobile using visualViewport (D-COMP #10)
  const fmtBar = document.querySelector<HTMLElement>('.lp-editor-toolbar-center');
  if (fmtBar && window.visualViewport) {
    const syncViewportDock = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      const offset = Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
      if (offset > 0) {
        fmtBar.style.setProperty('--vv-bottom', `${offset}px`);
      } else {
        fmtBar.style.removeProperty('--vv-bottom');
        if (!fmtBar.getAttribute('style')) fmtBar.removeAttribute('style');
      }
    };
    window.visualViewport.addEventListener('resize', syncViewportDock);
    window.visualViewport.addEventListener('scroll', syncViewportDock);
    syncViewportDock();
  }
}

function bootEditorPage(): void {
  initDismissibleNotices(document);

  const isFixtureMode = new URLSearchParams(window.location.search).has('fixture');
  const ctx = createEditorContext({ isFixtureMode, formatApiError });

  // Auto-grow writing surface textarea
  document.querySelectorAll<HTMLTextAreaElement>('textarea[data-lp-autogrow]').forEach((ta) => {
    autoGrowTextarea(ta);
    ta.addEventListener('input', () => autoGrowTextarea(ta));
  });
  window.addEventListener('resize', () => {
    document.querySelectorAll<HTMLTextAreaElement>('textarea[data-lp-autogrow]').forEach(autoGrowTextarea);
  });

  // Sign out
  const handleSignOut = async () => {
    try {
      const res = await apiRequest('/api/auth/logout', { method: 'POST' });
      if (!res.ok) {
        // Proceed to login redirect even if logout returned non-2xx
      }
    } catch {
      // Ignore network errors on logout
    }
    window.location.href = '/admin/login';
  };
  document.getElementById('ref-btn-signout')?.addEventListener('click', handleSignOut);
  document.getElementById('ref-mobile-signout')?.addEventListener('click', handleSignOut);

  // Dismiss first-run guide inside EmptyState
  const dismissGuideBtn = document.getElementById('ref-walkthrough-dismiss');
  dismissGuideBtn?.addEventListener('click', () => {
    const emptyState = document.getElementById('ref-empty-state');
    emptyState?.querySelector('.lp-empty-guide')?.remove();
    const titleEl = emptyState?.querySelector('.lp-empty-title');
    const bodyEl = emptyState?.querySelector('.lp-empty-body');
    const ctaEl = document.getElementById('ref-empty-start-btn');
    if (titleEl) titleEl.textContent = EDITOR_STRINGS.emptyState.title;
    if (bodyEl) bodyEl.textContent = EDITOR_STRINGS.emptyState.body;
    if (ctaEl) ctaEl.textContent = EDITOR_STRINGS.emptyState.action;
    dismissGuideBtn.remove();
    try {
      localStorage.setItem('lp_editor_walkthrough_dismissed', '1');
    } catch {
      // Ignore storage errors
    }
  });

  // Start new draft from EmptyState or Sidebar New entry
  const startNewDraft = () => {
    if (ctx.isDirty && !window.confirm('You have unsaved draft writing. Are you sure you want to leave?')) {
      return;
    }
    if (ctx.isFixtureMode) {
      const currentTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      window.location.href = `/admin/entries/editor?fixture=new-draft&theme=${currentTheme}`;
      return;
    }
    if (window.location.pathname.startsWith('/admin/entries') && window.location.pathname !== '/admin/entries/editor') {
      window.location.href = '/admin/entries/new';
      return;
    }
    window.location.href = '/admin?new=1';
  };
  document.getElementById('ref-empty-start-btn')?.addEventListener('click', startNewDraft);
  document.getElementById('ref-btn-new-entry')?.addEventListener('click', startNewDraft);

  // Mobile sidebar Entries (n) collapse toggle (UX-92)
  const sidebarToggle = document.getElementById('ref-sidebar-toggle');
  const entryListEl = document.getElementById('ref-entry-list');
  sidebarToggle?.addEventListener('click', () => {
    if (!entryListEl) return;
    const collapsed = entryListEl.getAttribute('data-collapsed') === 'true';
    entryListEl.setAttribute('data-collapsed', collapsed ? 'false' : 'true');
    sidebarToggle.setAttribute('aria-expanded', collapsed ? 'true' : 'false');
  });

  // Mount Tiptap editor (D-LAYOUT #8 & #9)
  const tiptapMountEl = document.getElementById('ref-tiptap-editor');
  const slashMenuEl = document.getElementById('ref-slash-menu');
  const selectionToolbarEl = document.getElementById('ref-selection-toolbar');
  if (tiptapMountEl && ctx.bodyInput) {
    const tiptapCtrl = mountTiptapEditor({
      mountEl: tiptapMountEl,
      textareaEl: ctx.bodyInput,
      slashMenuEl,
      selectionToolbarEl,
      onMarkdownChange: () => {
        ctx.markDirty();
      },
    });
    const mediaCtrl = initEditorMedia(tiptapCtrl);
    tiptapCtrl.setMediaHandlers({
      onOpenMediaDialog: mediaCtrl.openAddDialog,
      onEditMediaNode: mediaCtrl.openEditDialog,
      onUploadFile: mediaCtrl.handleDroppedOrPastedFile,
    });
    ctx.tiptapCtrl = tiptapCtrl;
  }

  initFormattingToolbar(ctx.tiptapCtrl);

  if (ctx.titleInput && ctx.titleInput.value) {
    ctx.titleInput.value = protectDateTokens(ctx.titleInput.value);
  }

  const structureCtrl = initEditorStructure(ctx);
  const historyCtrl = initEditorHistory(ctx);

  let settingsCtrl: EditorSettingsController | null = null;
  const saveCtrl = initEditorSave(ctx, {
    validateBuildFields: () => settingsCtrl?.validateBuildFields() ?? true,
    readBuildMeta: () =>
      settingsCtrl?.readBuildMeta() ?? { cover: null, primaryCta: null, secondaryCta: null },
    refreshHistory: historyCtrl.loadHistoryDrawer,
  });
  settingsCtrl = initEditorSettings(ctx, {
    onOpenSettings: structureCtrl.loadStructureData,
    openPublishPreFlight: saveCtrl.openPublishPreFlight,
    persistEntry: saveCtrl.persistEntry,
  });

  initStickyAndViewportChrome();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootEditorPage);
} else {
  bootEditorPage();
}
