import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import { markdownToTiptapDoc, tiptapDocToMarkdown } from '../../editor/markdown-bridge.js';
import type { PMJsonNode } from '../../editor/block-registry.js';
import {
  ButtonBlockNode,
  CalloutNode,
  ColumnNode,
  ColumnsNode,
  DirectiveBlockNode,
  MediaImageNode,
  MediaVideoNode,
  TableBlockNode,
} from './tiptap-nodes.js';

export interface SlashCommandItem {
  id: string;
  label: string;
  dividerBefore?: boolean;
  run: (editor: Editor) => void;
}

export function convertToPlainText(ed: Editor): void {
  const chain = ed.chain().focus();
  if (ed.isActive('bulletList') || ed.isActive('orderedList') || ed.isActive('blockquote')) {
    chain.clearNodes();
  }
  chain.setParagraph().run();
}

export function insertButtonBlock(ed: Editor): void {
  const { $from } = ed.state.selection;
  if ($from.parent.type.name === 'buttonBlock') {
    const afterPos = $from.after();
    ed.chain()
      .focus()
      .insertContentAt(afterPos, {
        type: 'buttonBlock',
        content: [{ type: 'text', text: 'Button' }],
      })
      .run();
    return;
  }
  ed.chain()
    .focus()
    .insertContent({
      type: 'buttonBlock',
      content: [{ type: 'text', text: 'Button' }],
    })
    .run();
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  { id: 'text', label: 'Text', run: (ed) => convertToPlainText(ed) },
  { id: 'h1', label: 'Heading 1', run: (ed) => ed.chain().focus().toggleHeading({ level: 1 }).run() },
  { id: 'h2', label: 'Heading 2', run: (ed) => ed.chain().focus().toggleHeading({ level: 2 }).run() },
  { id: 'h3', label: 'Heading 3', run: (ed) => ed.chain().focus().toggleHeading({ level: 3 }).run() },
  { id: 'bullet', label: 'Bullet list', run: (ed) => ed.chain().focus().toggleBulletList().run() },
  { id: 'ordered', label: 'Numbered list', run: (ed) => ed.chain().focus().toggleOrderedList().run() },
  { id: 'quote', label: 'Quote', run: (ed) => ed.chain().focus().toggleBlockquote().run() },
  { id: 'code', label: 'Code block', run: (ed) => ed.chain().focus().toggleCodeBlock().run() },
  { id: 'divider', label: 'Divider', run: (ed) => ed.chain().focus().setHorizontalRule().run() },
  { id: 'image', label: 'Image', run: () => {} },
  { id: 'video', label: 'Video', run: () => {} },
  {
    id: 'columns',
    label: '2 columns',
    run: (ed) =>
      ed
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
        .run(),
  },
  {
    id: 'columns3',
    label: '3 columns',
    run: (ed) =>
      ed
        .chain()
        .focus()
        .insertContent({
          type: 'columns',
          attrs: { cols: 3 },
          content: [
            { type: 'column', content: [{ type: 'paragraph' }] },
            { type: 'column', content: [{ type: 'paragraph' }] },
            { type: 'column', content: [{ type: 'paragraph' }] },
          ],
        })
        .run(),
  },
  {
    id: 'columns4',
    label: '4 columns',
    run: (ed) =>
      ed
        .chain()
        .focus()
        .insertContent({
          type: 'columns',
          attrs: { cols: 4 },
          content: [
            { type: 'column', content: [{ type: 'paragraph' }] },
            { type: 'column', content: [{ type: 'paragraph' }] },
            { type: 'column', content: [{ type: 'paragraph' }] },
            { type: 'column', content: [{ type: 'paragraph' }] },
          ],
        })
        .run(),
  },
  { id: 'button', label: 'Button', dividerBefore: true, run: (ed) => insertButtonBlock(ed) },
];

export interface MountedTiptapController {
  editor: Editor;
  isSourceMode: () => boolean;
  setSourceMode: (source: boolean) => void;
  setMarkdown: (md: string) => void;
  getMarkdown: () => string;
  setMediaHandlers: (handlers: {
    onOpenMediaDialog: (kind: 'image' | 'video', triggerEl?: HTMLElement | null) => void;
    onEditMediaNode: (target: { pos: number; nodeType: 'mediaImage' | 'mediaVideo'; attrs: Record<string, unknown> }, triggerEl?: HTMLElement | null) => void;
    onUploadFile: (file: File) => void;
  }) => void;
  destroy: () => void;
}

export function mountTiptapEditor(opts: {
  mountEl: HTMLElement;
  textareaEl: HTMLTextAreaElement;
  slashMenuEl?: HTMLElement | null;
  selectionToolbarEl?: HTMLElement | null;
  onMarkdownChange?: (md: string) => void;
  defaultSourceMode?: boolean;
}): MountedTiptapController {
  let sourceMode = Boolean(opts.defaultSourceMode);
  let dirtyFromInitial = false;
  let initialRawMd = opts.textareaEl.value;
  let suppressUpdate = false;
  let dismissedAtPos: number | null = null;
  let dismissedSelection: { from: number; to: number } | null = null;
  let linkFormOpen = false;
  let savedLinkRange: { from: number; to: number } | null = null;
  let mediaHandlers: {
    onOpenMediaDialog: (kind: 'image' | 'video', triggerEl?: HTMLElement | null) => void;
    onEditMediaNode: (target: { pos: number; nodeType: 'mediaImage' | 'mediaVideo'; attrs: Record<string, unknown> }, triggerEl?: HTMLElement | null) => void;
    onUploadFile: (file: File) => void;
  } | null = null;

  const getVisibleSlashButtons = (): HTMLButtonElement[] => {
    if (!opts.slashMenuEl) return [];
    return Array.from(opts.slashMenuEl.querySelectorAll<HTMLButtonElement>('button[data-slash-cmd]:not([hidden])'));
  };

  const setActiveSlashIndex = (idx: number, scrollIntoView = false) => {
    const visible = getVisibleSlashButtons();
    if (visible.length === 0) return;
    const clamped = ((idx % visible.length) + visible.length) % visible.length;
    visible.forEach((btn, i) => {
      btn.setAttribute('tabindex', i === clamped ? '0' : '-1');
      if (i === clamped) btn.setAttribute('data-active', 'true');
      else btn.removeAttribute('data-active');
    });
    if (scrollIntoView) {
      visible[clamped]?.scrollIntoView({ block: 'nearest' });
    }
  };

  const editor = new Editor({
    element: opts.mountEl,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: false,
      }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          class: 'lp-editor-link',
        },
      }),
      ButtonBlockNode,
      CalloutNode,
      ColumnNode,
      ColumnsNode,
      TableBlockNode,
      DirectiveBlockNode,
      MediaImageNode,
      MediaVideoNode,
    ],
    content: markdownToTiptapDoc(initialRawMd) as any,
    editorProps: {
      attributes: {
        class: 'lp-tiptap-prose',
        'aria-label': 'Entry body',
        role: 'textbox',
        'aria-multiline': 'true',
      },
      handlePaste: (_view, event) => {
        const files = event.clipboardData?.files;
        if (files && files.length > 0 && mediaHandlers) {
          const mediaFile = Array.from(files).find((f) => f.type.startsWith('image/') || f.type.startsWith('video/'));
          if (mediaFile) {
            event.preventDefault();
            mediaHandlers.onUploadFile(mediaFile);
            return true;
          }
        }
        const text = event.clipboardData?.getData('text/plain');
        const html = event.clipboardData?.getData('text/html');
        if (text && !html && /(^#{1,3}\s|^[-*+]\s|^\d+\.\s|^>\s|^```)/m.test(text)) {
          event.preventDefault();
          const parsed = markdownToTiptapDoc(text);
          if (parsed.content?.length) {
            editor.commands.insertContent(parsed.content as any);
          }
          return true;
        }
        return false;
      },
      handleKeyDown: (_view, event) => {
        const slashOpen = Boolean(opts.slashMenuEl && !opts.slashMenuEl.hasAttribute('hidden'));
        if (!slashOpen) {
          if (
            event.key === 'Escape' &&
            opts.selectionToolbarEl &&
            !opts.selectionToolbarEl.hasAttribute('hidden')
          ) {
            event.preventDefault();
            const { from, to } = editor.state.selection;
            dismissedSelection = { from, to };
            hideSelectionToolbar();
            return true;
          }
          return false;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          dismissedAtPos = editor.state.selection.from;
          opts.slashMenuEl?.setAttribute('hidden', '');
          return true;
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          const visible = getVisibleSlashButtons();
          if (visible.length > 0) {
            event.preventDefault();
            const currentIdx = Math.max(0, visible.findIndex((btn) => btn.getAttribute('data-active') === 'true'));
            setActiveSlashIndex(currentIdx + (event.key === 'ArrowDown' ? 1 : -1), true);
            return true;
          }
        }
        if (event.key === 'Enter') {
          const visible = getVisibleSlashButtons();
          const target = visible.find((btn) => btn.getAttribute('data-active') === 'true') ?? visible[0];
          if (target) {
            event.preventDefault();
            target.click();
            return true;
          }
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (suppressUpdate) return;
      dirtyFromInitial = true;
      dismissedAtPos = null;
      const md = tiptapDocToMarkdown(ed.getJSON() as PMJsonNode);
      opts.textareaEl.value = md;
      opts.onMarkdownChange?.(md);
      updateSlashMenu(ed);
      updateSelectionToolbar(ed);
    },
    onSelectionUpdate: ({ editor: ed }) => {
      if (suppressUpdate) return;
      if (dismissedAtPos !== null && ed.state.selection.from !== dismissedAtPos) {
        dismissedAtPos = null;
      }
      if (
        dismissedSelection &&
        (ed.state.selection.from !== dismissedSelection.from || ed.state.selection.to !== dismissedSelection.to)
      ) {
        dismissedSelection = null;
      }
      updateSlashMenu(ed);
      updateSelectionToolbar(ed);
    },
    onBlur: ({ event }) => {
      const nextTarget = (event as FocusEvent | undefined)?.relatedTarget as Node | null;
      if (
        nextTarget &&
        (opts.mountEl.contains(nextTarget) ||
          opts.slashMenuEl?.contains(nextTarget) ||
          opts.selectionToolbarEl?.contains(nextTarget))
      ) {
        return;
      }
      opts.slashMenuEl?.setAttribute('hidden', '');
      hideSelectionToolbar();
    },
  });

  const getSlashQuery = (ed: Editor): string | null => {
    const { selection } = ed.state;
    if (!selection.empty) return null;
    const { $from } = selection;
    if ($from.parent.type.name === 'codeBlock') return null;
    const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\n', (node) =>
      node.type.name === 'hardBreak' ? '\n' : '\ufffc'
    );
    const m = /(?:^|[\s\u200b\ufffc])\/([a-z0-9]*)$/i.exec(textBefore);
    return m ? m[1].toLowerCase() : null;
  };

  const positionSlashMenu = (ed: Editor, menu: HTMLElement) => {
    const surfaceWrap = opts.mountEl.parentElement;
    if (!surfaceWrap) return;
    try {
      const { from } = ed.state.selection;
      const coords = ed.view.coordsAtPos(from);
      const wrapRect = surfaceWrap.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      const menuW = menuRect.width || menu.offsetWidth || 200;
      const menuH = menuRect.height || menu.offsetHeight || 240;

      const stickyBar = document.querySelector<HTMLElement>('.lp-editor-toolbar-sticky');
      const stickyBottom = stickyBar ? stickyBar.getBoundingClientRect().bottom : 0;
      const topLimit = Math.max(8, Math.round(stickyBottom) + 8);

      const fmtBar = document.getElementById('ref-format-bar');
      const fmtBarRect = fmtBar && fmtBar.offsetParent !== null ? fmtBar.getBoundingClientRect() : null;
      const bottomLimit = fmtBarRect && fmtBarRect.top > topLimit + 64
        ? Math.min(window.innerHeight - 12, Math.round(fmtBarRect.top) - 8)
        : window.innerHeight - 12;

      const caretGap = 6;
      let viewportTop = coords.bottom + caretGap;
      if (viewportTop + menuH > bottomLimit) {
        const aboveTop = coords.top - menuH - caretGap;
        if (aboveTop >= topLimit) {
          viewportTop = aboveTop;
        } else {
          viewportTop = Math.max(topLimit, bottomLimit - menuH);
        }
      }
      viewportTop = Math.max(topLimit, Math.min(viewportTop, Math.max(topLimit, bottomLimit - menuH)));

      const edgePad = 8;
      const maxViewportLeft = Math.max(edgePad, window.innerWidth - menuW - edgePad);
      const viewportLeft = Math.max(edgePad, Math.min(coords.left, maxViewportLeft));

      const relTop = Math.round(viewportTop - wrapRect.top);
      const relLeft = Math.round(viewportLeft - wrapRect.left);
      menu.style.setProperty('--_slash-top', `${relTop}px`);
      menu.style.setProperty('--_slash-left', `${relLeft}px`);
    } catch {
      // Ignore positioning errors when layout metrics are unavailable (e.g. jsdom)
    }
  };

  const updateSlashMenu = (ed: Editor) => {
    const menu = opts.slashMenuEl;
    if (!menu) return;
    if (dismissedAtPos !== null && ed.state.selection.from === dismissedAtPos) {
      menu.setAttribute('hidden', '');
      return;
    }
    const query = getSlashQuery(ed);
    if (query === null) {
      menu.setAttribute('hidden', '');
      return;
    }
    let visibleCount = 0;
    menu.querySelectorAll<HTMLButtonElement>('button[data-slash-cmd]').forEach((btn) => {
      const id = (btn.getAttribute('data-slash-cmd') || '').toLowerCase();
      const label = (btn.textContent || '').toLowerCase();
      const match = !query || id.startsWith(query) || label.includes(query);
      if (match) {
        btn.removeAttribute('hidden');
        visibleCount++;
      } else {
        btn.setAttribute('hidden', '');
      }
    });
    if (visibleCount > 0) {
      menu.querySelectorAll<HTMLElement>('[data-slash-divider="true"]').forEach((divider) => {
        let hasBefore = false;
        let hasAfter = false;
        let prev = divider.previousElementSibling;
        while (prev) {
          if (prev.matches('button[data-slash-cmd]:not([hidden])')) {
            hasBefore = true;
            break;
          }
          prev = prev.previousElementSibling;
        }
        let next = divider.nextElementSibling;
        while (next) {
          if (next.matches('button[data-slash-cmd]:not([hidden])')) {
            hasAfter = true;
            break;
          }
          next = next.nextElementSibling;
        }
        if (hasBefore && hasAfter) divider.removeAttribute('hidden');
        else divider.setAttribute('hidden', '');
      });
      menu.removeAttribute('hidden');
      setActiveSlashIndex(0);
      positionSlashMenu(ed, menu);
    } else {
      menu.setAttribute('hidden', '');
    }
  };

  const selToolbar = opts.selectionToolbarEl ?? null;
  const selActionsEl = selToolbar?.querySelector<HTMLElement>('#ref-sel-actions') ?? null;
  const selBoldBtn = selToolbar?.querySelector<HTMLButtonElement>('#ref-sel-bold') ?? null;
  const selItalicBtn = selToolbar?.querySelector<HTMLButtonElement>('#ref-sel-italic') ?? null;
  const selLinkBtn = selToolbar?.querySelector<HTMLButtonElement>('#ref-sel-link') ?? null;
  const selLinkFormEl = selToolbar?.querySelector<HTMLElement>('#ref-sel-link-form') ?? null;
  const selLinkInput = selToolbar?.querySelector<HTMLInputElement>('#ref-sel-link-input') ?? null;
  const selLinkApplyBtn = selToolbar?.querySelector<HTMLButtonElement>('#ref-sel-link-apply') ?? null;
  const selLinkRemoveBtn = selToolbar?.querySelector<HTMLButtonElement>('#ref-sel-link-remove') ?? null;

  const normalizeLinkUrl = (raw: string): string | null => {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (/^(javascript|vbscript|data):/i.test(trimmed)) return null;
    if (/^(https?:\/\/|mailto:|\/|#|\?)/i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
  };

  const closeLinkForm = () => {
    linkFormOpen = false;
    savedLinkRange = null;
    selLinkFormEl?.setAttribute('hidden', '');
    selActionsEl?.removeAttribute('hidden');
    selLinkInput?.removeAttribute('aria-invalid');
  };

  const hideSelectionToolbar = () => {
    closeLinkForm();
    selToolbar?.setAttribute('hidden', '');
  };

  const syncSelectionToolbarStates = (ed: Editor) => {
    selBoldBtn?.setAttribute('aria-pressed', ed.isActive('bold') ? 'true' : 'false');
    selItalicBtn?.setAttribute('aria-pressed', ed.isActive('italic') ? 'true' : 'false');
    selLinkBtn?.setAttribute('aria-pressed', ed.isActive('link') ? 'true' : 'false');
  };

  const positionSelectionToolbar = (ed: Editor, toolbar: HTMLElement) => {
    const surfaceWrap = opts.mountEl.parentElement;
    if (!surfaceWrap) return;
    try {
      const range = savedLinkRange ?? { from: ed.state.selection.from, to: ed.state.selection.to };
      const startCoords = ed.view.coordsAtPos(range.from);
      const endCoords = ed.view.coordsAtPos(range.to);
      let selTop = Math.min(startCoords.top, endCoords.top);
      let selBottom = Math.max(startCoords.bottom, endCoords.bottom);
      let selLeft = Math.min(startCoords.left, endCoords.left);
      let selRight = Math.max(startCoords.right, endCoords.right);

      const domSel = window.getSelection();
      if (domSel && domSel.rangeCount > 0 && !domSel.isCollapsed) {
        const domRange = domSel.getRangeAt(0);
        if (opts.mountEl.contains(domRange.commonAncestorContainer)) {
          const domRect = domRange.getBoundingClientRect();
          if (domRect.width > 0 || domRect.height > 0) {
            selTop = domRect.top;
            selBottom = domRect.bottom;
            selLeft = domRect.left;
            selRight = domRect.right;
          }
        }
      }

      const wrapRect = surfaceWrap.getBoundingClientRect();
      const tbRect = toolbar.getBoundingClientRect();
      const tbW = tbRect.width || toolbar.offsetWidth || 132;
      const tbH = tbRect.height || toolbar.offsetHeight || 44;

      const stickyBar = document.querySelector<HTMLElement>('.lp-editor-toolbar-sticky');
      const stickyBottom = stickyBar ? stickyBar.getBoundingClientRect().bottom : 0;
      const topLimit = Math.max(8, Math.round(stickyBottom) + 8);

      const fmtBar = document.getElementById('ref-format-bar');
      const fmtBarRect = fmtBar && fmtBar.offsetParent !== null ? fmtBar.getBoundingClientRect() : null;
      const bottomLimit =
        fmtBarRect && fmtBarRect.top > topLimit + 48
          ? Math.min(window.innerHeight - 12, Math.round(fmtBarRect.top) - 8)
          : window.innerHeight - 12;

      const gap = 8;
      let viewportTop = selTop - tbH - gap;
      if (viewportTop < topLimit) {
        const belowTop = selBottom + gap;
        if (belowTop + tbH <= bottomLimit) {
          viewportTop = belowTop;
        } else {
          viewportTop = Math.max(topLimit, Math.min(viewportTop, bottomLimit - tbH));
        }
      }
      viewportTop = Math.max(topLimit, Math.min(viewportTop, Math.max(topLimit, bottomLimit - tbH)));

      const edgePad = 8;
      const selMidX = (selLeft + selRight) / 2;
      const maxViewportLeft = Math.max(edgePad, window.innerWidth - tbW - edgePad);
      const viewportLeft = Math.max(edgePad, Math.min(Math.round(selMidX - tbW / 2), maxViewportLeft));

      const relTop = Math.round(viewportTop - wrapRect.top);
      const relLeft = Math.round(viewportLeft - wrapRect.left);
      toolbar.style.setProperty('--_sel-top', `${relTop}px`);
      toolbar.style.setProperty('--_sel-left', `${relLeft}px`);
    } catch {
      // Ignore positioning errors when layout metrics are unavailable (e.g. jsdom)
    }
  };

  const updateSelectionToolbar = (ed: Editor) => {
    if (!selToolbar) return;
    if (sourceMode) {
      hideSelectionToolbar();
      return;
    }
    if (linkFormOpen) {
      syncSelectionToolbarStates(ed);
      return;
    }
    const slashOpen = Boolean(opts.slashMenuEl && !opts.slashMenuEl.hasAttribute('hidden'));
    const { selection } = ed.state;
    const isNodeSel = Boolean((selection as unknown as { node?: unknown }).node);
    if (slashOpen || selection.empty || isNodeSel || selection.from >= selection.to) {
      hideSelectionToolbar();
      return;
    }
    if (
      dismissedSelection &&
      dismissedSelection.from === selection.from &&
      dismissedSelection.to === selection.to
    ) {
      selToolbar.setAttribute('hidden', '');
      return;
    }
    syncSelectionToolbarStates(ed);
    selToolbar.removeAttribute('hidden');
    positionSelectionToolbar(ed, selToolbar);
  };

  const applyLinkFromForm = () => {
    if (!linkFormOpen || !selLinkInput) return;
    const normalized = normalizeLinkUrl(selLinkInput.value);
    if (normalized === null) {
      selLinkInput.setAttribute('aria-invalid', 'true');
      selLinkInput.focus();
      return;
    }
    const range = savedLinkRange ?? { from: editor.state.selection.from, to: editor.state.selection.to };
    editor.view.focus();
    closeLinkForm();
    if (normalized === '') {
      editor.chain().setTextSelection(range).extendMarkRange('link').unsetLink().run();
    } else {
      editor.chain().setTextSelection(range).setLink({ href: normalized }).run();
    }
    updateSelectionToolbar(editor);
  };

  if (selToolbar) {
    for (const btn of [selBoldBtn, selItalicBtn, selLinkBtn, selLinkApplyBtn, selLinkRemoveBtn]) {
      btn?.addEventListener('mousedown', (e) => e.preventDefault());
    }
    selBoldBtn?.addEventListener('click', () => {
      editor.chain().focus().toggleBold().run();
      updateSelectionToolbar(editor);
    });
    selItalicBtn?.addEventListener('click', () => {
      editor.chain().focus().toggleItalic().run();
      updateSelectionToolbar(editor);
    });
    selLinkBtn?.addEventListener('click', () => {
      const { from, to } = editor.state.selection;
      if (from >= to) return;
      savedLinkRange = { from, to };
      const existingHref = String(editor.getAttributes('link')?.href ?? '');
      if (selLinkInput) {
        selLinkInput.value = existingHref;
        selLinkInput.removeAttribute('aria-invalid');
      }
      if (selLinkRemoveBtn) {
        if (existingHref) selLinkRemoveBtn.removeAttribute('hidden');
        else selLinkRemoveBtn.setAttribute('hidden', '');
      }
      linkFormOpen = true;
      selActionsEl?.setAttribute('hidden', '');
      selLinkFormEl?.removeAttribute('hidden');
      positionSelectionToolbar(editor, selToolbar);
      selLinkInput?.focus();
      selLinkInput?.select();
    });
    selLinkApplyBtn?.addEventListener('click', applyLinkFromForm);
    selLinkRemoveBtn?.addEventListener('click', () => {
      const range = savedLinkRange ?? { from: editor.state.selection.from, to: editor.state.selection.to };
      editor.view.focus();
      closeLinkForm();
      editor.chain().setTextSelection(range).extendMarkRange('link').unsetLink().run();
      updateSelectionToolbar(editor);
    });
    selLinkInput?.addEventListener('keydown', (e) => {
      if (!linkFormOpen) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        applyLinkFromForm();
      }
    });
    selToolbar.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        const range = savedLinkRange ?? { from: editor.state.selection.from, to: editor.state.selection.to };
        dismissedSelection = range;
        editor.view.focus();
        hideSelectionToolbar();
        editor.chain().setTextSelection(range).run();
      }
    });
    selToolbar.addEventListener('focusout', (e) => {
      const nextTarget = (e as FocusEvent).relatedTarget as Node | null;
      if (nextTarget && (selToolbar.contains(nextTarget) || opts.mountEl.contains(nextTarget))) {
        return;
      }
      hideSelectionToolbar();
    });
  }

  if (opts.slashMenuEl) {
    opts.slashMenuEl.innerHTML = SLASH_COMMANDS.map((cmd, idx) => {
      const divider = cmd.dividerBefore
        ? '<div class="lp-slash-divider" role="separator" data-slash-divider="true"></div>'
        : '';
      return `${divider}<button data-c="Button" type="button" role="menuitem" class="lp-btn lp-btn-quiet lp-btn-sm lp-menu-item" data-slash-cmd="${cmd.id}" tabindex="${idx === 0 ? '0' : '-1'}">${cmd.label}</button>`;
    }).join('');

    opts.slashMenuEl.addEventListener('mousedown', (e) => e.preventDefault());
    opts.slashMenuEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement)?.closest?.('button[data-slash-cmd]') as HTMLButtonElement | null;
      if (!btn) return;
      const cmdId = btn.getAttribute('data-slash-cmd');
      const cmd = SLASH_COMMANDS.find((c) => c.id === cmdId);
      if (!cmd) return;
      const query = getSlashQuery(editor) ?? '';
      const { from, $from } = editor.state.selection;
      const deleteFrom = Math.max($from.start(), from - query.length - 1);
      editor.chain().focus().deleteRange({ from: deleteFrom, to: from }).run();
      opts.slashMenuEl?.setAttribute('hidden', '');
      if (cmdId === 'image' || cmdId === 'video') {
        mediaHandlers?.onOpenMediaDialog(cmdId, opts.mountEl);
      } else {
        cmd.run(editor);
      }
    });
  }

  // Drop target is the editor surface (never inside the dialog)
  const surfaceWrap = opts.mountEl.parentElement;
  if (surfaceWrap) {
    surfaceWrap.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        surfaceWrap.classList.add('is-drop-active');
      }
    });
    surfaceWrap.addEventListener('dragleave', () => {
      surfaceWrap.classList.remove('is-drop-active');
    });
    surfaceWrap.addEventListener('drop', (e) => {
      surfaceWrap.classList.remove('is-drop-active');
      const files = e.dataTransfer?.files;
      if (!files || files.length === 0 || !mediaHandlers) return;
      const mediaFile = Array.from(files).find((f) => f.type.startsWith('image/') || f.type.startsWith('video/'));
      if (!mediaFile) return;
      e.preventDefault();
      // Drop-to-columns: if dropped onto a .lp-editor-column, place cursor inside that column before inserting
      const dropTarget = (e.target as HTMLElement | null)?.closest?.('.lp-editor-column') as HTMLElement | null;
      if (dropTarget) {
        try {
          const colPos = editor.view.posAtDOM(dropTarget, 0);
          editor.commands.setTextSelection(Math.min(colPos + 1, editor.state.doc.content.size));
        } catch {
          // Fallback to current selection
        }
      }
      mediaHandlers.onUploadFile(mediaFile);
    });
  }

  // Clicking Edit button (or figure) on an inserted media block opens the unified dialog in Edit mode
  opts.mountEl.addEventListener('click', (e) => {
    const targetEl = e.target as HTMLElement | null;
    const editBtn = targetEl?.closest<HTMLElement>('[data-media-edit="true"]');
    const figureEl = targetEl?.closest<HTMLElement>('figure[data-media-node]');
    if (!editBtn && !figureEl) return;
    if (!mediaHandlers || !figureEl) return;
    e.preventDefault();
    const pos = editor.view.posAtDOM(figureEl, 0);
    let resolvedPos = pos;
    let node = editor.state.doc.nodeAt(resolvedPos);
    if (!node || (node.type.name !== 'mediaImage' && node.type.name !== 'mediaVideo')) {
      resolvedPos = Math.max(0, pos - 1);
      node = editor.state.doc.nodeAt(resolvedPos);
    }
    if (node && (node.type.name === 'mediaImage' || node.type.name === 'mediaVideo')) {
      mediaHandlers.onEditMediaNode(
        {
          pos: resolvedPos,
          nodeType: node.type.name as 'mediaImage' | 'mediaVideo',
          attrs: { ...node.attrs },
        },
        editBtn || figureEl
      );
    }
  });

  const applyVisibility = () => {
    if (sourceMode) {
      opts.slashMenuEl?.setAttribute('hidden', '');
      hideSelectionToolbar();
      opts.mountEl.setAttribute('hidden', '');
      opts.textareaEl.removeAttribute('hidden');
      opts.textareaEl.classList.remove('lp-is-hidden');
    } else {
      opts.mountEl.removeAttribute('hidden');
      opts.textareaEl.setAttribute('hidden', '');
      opts.textareaEl.classList.add('lp-is-hidden');
    }
  };
  applyVisibility();

  opts.textareaEl.addEventListener('input', () => {
    dirtyFromInitial = true;
    const raw = opts.textareaEl.value;
    suppressUpdate = true;
    editor.commands.setContent(markdownToTiptapDoc(raw) as any);
    suppressUpdate = false;
    opts.onMarkdownChange?.(raw);
  });

  return {
    editor,
    isSourceMode: () => sourceMode,
    setSourceMode: (next: boolean) => {
      if (next === sourceMode) return;
      if (next && dirtyFromInitial) {
        opts.textareaEl.value = tiptapDocToMarkdown(editor.getJSON() as PMJsonNode);
      } else if (!next) {
        suppressUpdate = true;
        editor.commands.setContent(markdownToTiptapDoc(opts.textareaEl.value) as any);
        suppressUpdate = false;
      }
      sourceMode = next;
      applyVisibility();
    },
    setMarkdown: (md: string) => {
      initialRawMd = md;
      dirtyFromInitial = false;
      opts.textareaEl.value = md;
      suppressUpdate = true;
      editor.commands.setContent(markdownToTiptapDoc(md) as any);
      suppressUpdate = false;
    },
    getMarkdown: () => {
      if (!dirtyFromInitial) return initialRawMd;
      if (sourceMode) return opts.textareaEl.value;
      return tiptapDocToMarkdown(editor.getJSON() as PMJsonNode);
    },
    setMediaHandlers: (handlers) => {
      mediaHandlers = handlers;
    },
    destroy: () => editor.destroy(),
  };
}
