import { resolveEntrySection } from '@limn/core';
import { escapeHtml } from '../../../lib/html.js';
import {
  renderButton,
  renderIcon,
  renderIconButton,
  renderSegmentedControl,
  renderStatusDot,
} from '../../../primitives/index.js';
import { renderStatusLine } from '../../../components/index.js';
import { EDITOR_STRINGS } from '../../../strings/admin/editor.js';
import type { ReferenceEditorEntry, ReferenceEntryVisibility } from './editor.js';

export function formatVisibilityLabel(vis: ReferenceEntryVisibility): string {
  return EDITOR_STRINGS.states[vis];
}

function visibilityTone(vis: ReferenceEntryVisibility): 'ok' | 'warn' | 'neutral' {
  if (vis === 'public') return 'ok';
  if (vis === 'unlisted') return 'warn';
  return 'neutral';
}

function formatDateSummary(isoDate: string): string {
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDetailsMeta(entry: ReferenceEditorEntry): string {
  const section = resolveEntrySection(entry.profile, { slug: entry.slug });
  const dateStr = formatDateSummary(entry.date);
  const temporalStr = EDITOR_STRINGS.temporalShort[entry.temporalConfidence] ?? 'Exact';
  const profileStr = EDITOR_STRINGS.profileShort[entry.profile] ?? 'Freeform';
  return `${section.label} · ${profileStr} · ${dateStr} · ${temporalStr}`;
}

function renderVisibilityMenuItem(
  vis: ReferenceEntryVisibility,
  current: ReferenceEntryVisibility,
  label: string
): string {
  const checked = vis === current;
  return `<button data-c="Button" type="button" role="menuitemradio" aria-checked="${checked ? 'true' : 'false'}" class="lp-btn lp-btn-quiet lp-btn-sm lp-menu-item lp-menu-item-vis" data-vis="${vis}"><span class="lp-menu-check">${renderIcon({ name: 'check-circle', size: 16 })}</span><span>${escapeHtml(label)}</span></button>`;
}

export function renderEditorSelectionToolbar(): string {
  const boldBtn = renderIconButton({
    id: 'ref-sel-bold',
    ariaLabel: 'Bold',
    title: 'Bold (Ctrl+B)',
    icon: 'bold',
    iconSize: 16,
    variant: 'quiet',
    size: 'sm',
    dataAttrs: { format: 'bold' },
  }).replace('<button ', '<button aria-pressed="false" ');
  const italicBtn = renderIconButton({
    id: 'ref-sel-italic',
    ariaLabel: 'Italic',
    title: 'Italic (Ctrl+I)',
    icon: 'italic',
    iconSize: 16,
    variant: 'quiet',
    size: 'sm',
    dataAttrs: { format: 'italic' },
  }).replace('<button ', '<button aria-pressed="false" ');
  const linkBtn = renderIconButton({
    id: 'ref-sel-link',
    ariaLabel: 'Link',
    title: 'Link',
    icon: 'link',
    iconSize: 16,
    variant: 'quiet',
    size: 'sm',
    dataAttrs: { format: 'link' },
  }).replace('<button ', '<button aria-pressed="false" ');
  const removeBtn = renderButton({
    id: 'ref-sel-link-remove',
    label: 'Remove',
    variant: 'quiet',
    size: 'sm',
  }).replace('<button ', '<button hidden ');

  return `<div id="ref-selection-toolbar" data-c="Overlay" class="lp-editor-selection-toolbar" data-overlay="true" role="toolbar" aria-label="Text formatting" hidden>
  <div id="ref-sel-actions" class="lp-editor-selection-actions">
    ${boldBtn}
    ${italicBtn}
    ${linkBtn}
  </div>
  <div id="ref-sel-link-form" class="lp-editor-selection-link-form" hidden>
    <input id="ref-sel-link-input" data-c="Field" type="url" class="lp-input lp-editor-selection-link-input" placeholder="https://example.com" aria-label="Link URL" />
    ${renderButton({ id: 'ref-sel-link-apply', label: 'Apply', variant: 'primary', size: 'sm' })}
    ${removeBtn}
  </div>
</div>`;
}

export function renderEditorFormattingBar(): string {
  return `<div id="ref-format-bar" class="lp-editor-toolbar-center lp-format-bar" role="toolbar" aria-label="Formatting">
  ${renderIconButton({ id: 'ref-fmt-text', ariaLabel: 'Text', title: 'Text', icon: 'text', iconSize: 16, variant: 'quiet', size: 'sm', dataAttrs: { format: 'text' } })}
  ${renderIconButton({ id: 'ref-fmt-h1', ariaLabel: 'Heading 1', title: 'Heading 1', icon: 'heading-1', iconSize: 16, variant: 'quiet', size: 'sm', dataAttrs: { format: 'h1' } })}
  ${renderIconButton({ id: 'ref-fmt-h2', ariaLabel: 'Heading 2', title: 'Heading 2', icon: 'heading-2', iconSize: 16, variant: 'quiet', size: 'sm', dataAttrs: { format: 'h2' } })}
  ${renderIconButton({ id: 'ref-fmt-h3', ariaLabel: 'Heading 3', title: 'Heading 3', icon: 'heading-3', iconSize: 16, variant: 'quiet', size: 'sm', dataAttrs: { format: 'h3' } })}
  ${renderIconButton({ id: 'ref-fmt-bullet', ariaLabel: 'Bullet list', title: 'Bullet list', icon: 'list', iconSize: 16, variant: 'quiet', size: 'sm', dataAttrs: { format: 'list' } })}
  ${renderIconButton({ id: 'ref-fmt-ordered', ariaLabel: 'Numbered list', title: 'Numbered list', icon: 'list-ordered', iconSize: 16, variant: 'quiet', size: 'sm', dataAttrs: { format: 'ordered' } })}
  ${renderIconButton({ id: 'ref-fmt-quote', ariaLabel: 'Quote', title: 'Quote', icon: 'quote', iconSize: 16, variant: 'quiet', size: 'sm', dataAttrs: { format: 'quote' } })}
  ${renderIconButton({ id: 'ref-fmt-code', ariaLabel: 'Code block', title: 'Code block', icon: 'code', iconSize: 16, variant: 'quiet', size: 'sm', dataAttrs: { format: 'code' } })}
  ${renderIconButton({ id: 'ref-fmt-image', ariaLabel: 'Insert image', title: 'Insert image', icon: 'image', iconSize: 16, variant: 'quiet', size: 'sm', dataAttrs: { format: 'image' } })}
  ${renderIconButton({ id: 'ref-fmt-video', ariaLabel: 'Insert video', title: 'Insert video', icon: 'video', iconSize: 16, variant: 'quiet', size: 'sm', dataAttrs: { format: 'video' } })}
  ${renderIconButton({ id: 'ref-fmt-columns', ariaLabel: 'Insert columns', title: 'Insert columns', icon: 'columns', iconSize: 16, variant: 'quiet', size: 'sm', dataAttrs: { format: 'columns' } })}
  <span class="lp-format-bar-divider" role="separator" aria-orientation="vertical"></span>
  ${renderIconButton({ id: 'ref-fmt-button', ariaLabel: 'Insert button', title: 'Insert button', icon: 'button', iconSize: 16, variant: 'quiet', size: 'sm', dataAttrs: { format: 'button' } })}
  <span class="lp-format-bar-divider" role="separator" aria-orientation="vertical"></span>
  ${renderIconButton({ id: 'ref-btn-source-toggle', ariaLabel: 'Markdown source', title: 'Markdown source', icon: 'source', iconSize: 16, variant: 'quiet', size: 'sm', dataAttrs: { 'aria-pressed': 'false', format: 'source' } })}
</div>`;
}

export function renderEditorToolbar(
  _entry: ReferenceEditorEntry,
  _statusMessage: string,
  _statusTone: 'info' | 'ok' | 'warn' | 'danger'
): string {
  const saveLabel = 'Save';

  return `<div class="lp-editor-toolbar-sticky"><div id="ref-editor-toolbar" class="lp-editor-toolbar lp-editor-header-row" role="toolbar" aria-label="Editor toolbar">
  <div class="lp-editor-toolbar-left">
    ${renderIconButton({
      id: 'ref-btn-history',
      ariaLabel: 'History',
      title: 'History',
      icon: 'clock',
      iconSize: 16,
      variant: 'quiet',
      size: 'sm',
      dataAttrs: { 'aria-expanded': 'false', 'aria-pressed': 'false', 'aria-controls': 'ref-entries-drawer' },
    })}
  </div>
  <div class="lp-editor-toolbar-center-slot">
    ${renderSegmentedControl({
      id: 'ref-view-switch',
      ariaLabel: 'Editor view',
      iconOnlyBelow640: true,
      options: [
        { id: 'ref-switch-edit', value: 'edit', label: 'Edit', icon: 'edit' },
        { id: 'ref-switch-settings', value: 'settings', label: 'Settings', icon: 'sliders' },
      ],
      selectedValue: 'edit',
    })}
  </div>
  <div class="lp-editor-toolbar-right">
    ${renderIconButton({
      id: 'ref-btn-delete',
      ariaLabel: EDITOR_STRINGS.actions.deleteEntry,
      title: EDITOR_STRINGS.actions.deleteEntry,
      icon: 'trash',
      iconSize: 16,
      variant: 'quiet',
      size: 'sm',
      className: 'lp-editor-desktop-only',
    })}
    ${renderIconButton({
      id: 'ref-btn-more',
      ariaLabel: 'More actions',
      title: 'More actions',
      icon: 'more',
      iconSize: 16,
      variant: 'quiet',
      size: 'sm',
      className: 'lp-editor-mobile-only',
    })}
    ${renderButton({ id: 'ref-btn-save', label: saveLabel, variant: 'primary', size: 'sm' })}
  </div>
</div></div>`;
}
