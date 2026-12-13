import { renderAdminShell, renderPageTemplate } from '../../../layouts/admin-shell.js';
import { renderButton, renderField, renderIcon, renderItem, renderList, renderText } from '../../../primitives/index.js';
import { ENTRY_TYPES } from '../../../primitives/generated-vocab.js';
import { resolveEntrySection } from '@living-portfolio/core';
import { renderDialog, renderEmptyState, renderPageNotice } from '../../../components/index.js';
import { adaptDataSource, type WebDataClient } from '../../../lib/data-source.js';
import { escapeHtml } from '../../../lib/html.js';
import { formatAdminDate } from '@living-portfolio/ui-core';
import { ENTRIES_LIST_STRINGS } from '../../../strings/admin/entries-list.js';
import { ENTRIES_LIST_SCRIPT } from './list-script.js';

export interface EntriesListOptions {
  nonce?: string;
  siteName?: string;
  answeringEnabled?: boolean;
  page?: number;
  limit?: number;
  typeFilter?: string;
  simulateError?: boolean;
}

function visibilityLabel(vis?: string): string {
  if (vis === 'private') return 'Draft';
  if (vis === 'unlisted') return 'Unlisted';
  return 'Public';
}

export async function renderAdminEntriesListPage(
  client: WebDataClient,
  options: EntriesListOptions = {}
): Promise<string> {
  const ds = adaptDataSource(client);
  const activeTypeFilter =
    options.typeFilter && ENTRY_TYPES.some((t) => t.value === options.typeFilter)
      ? options.typeFilter
      : 'all';
  const rawEntries = options.simulateError ? [] : await ds.listEntries({ includePrivate: true });
  const allEntries =
    activeTypeFilter === 'all'
      ? rawEntries
      : rawEntries.filter((e) => resolveEntrySection(e.profile).id === activeTypeFilter);
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.max(1, options.limit ?? 10);
  const total = allEntries.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const paged = allEntries.slice((page - 1) * limit, page * limit);

  const rowsHtml = paged
    .map((entry) =>
      renderItem({
        href: `/admin/entries/${encodeURIComponent(entry.id)}`,
        title: entry.title || 'Untitled',
        subtitle: (entry.profile || 'freeform')
          .replace(/-/g, ' ')
          .replace(/^\w/, (ch: string) => ch.toUpperCase()),
        meta: (entry as any).updated_at ? `Updated ${formatAdminDate((entry as any).updated_at)}` : undefined,
        statusLabel: visibilityLabel(entry.visibility),
        statusTone: entry.visibility === 'public' ? 'ok' : entry.visibility === 'unlisted' ? 'warn' : 'neutral',
        showChevron: true,
        attributes: `data-entry-row="${escapeHtml(entry.id)}"`,
      })
    )
    .join('\n');

  const deleteDialogHtml = renderDialog({
    id: 'entries-delete-dialog',
    title: ENTRIES_LIST_STRINGS.deleteDialog.title,
    open: false,
    bodyHtml: `<p>${escapeHtml(ENTRIES_LIST_STRINGS.deleteDialog.warning)}</p>
<div class="lp-field">
  <label class="lp-field-label" for="entries-delete-confirm-input">${escapeHtml(ENTRIES_LIST_STRINGS.deleteDialog.inputLabel)}</label>
  <input data-c="Field" type="text" id="entries-delete-confirm-input" class="lp-input" autocomplete="off" />
</div>`,
    footerHtml: `${renderButton({ id: 'entries-delete-cancel', label: ENTRIES_LIST_STRINGS.deleteDialog.cancelLabel, variant: 'secondary', size: 'sm' })}
${renderButton({ id: 'btn-entries-delete-confirm', label: ENTRIES_LIST_STRINGS.deleteDialog.confirmLabel, variant: 'danger', size: 'sm', disabled: true })}`,
  });

  const emptyStateHtml = renderEmptyState({
    id: 'entries-empty-state',
    headingTag: 'h2',
    title: ENTRIES_LIST_STRINGS.states.emptyTitle,
    body: ENTRIES_LIST_STRINGS.states.emptyBody,
    actionHtml: `<a id="btn-entries-empty-import" data-c="Button" href="/admin/entries/import" class="lp-btn lp-btn-secondary lp-btn-sm"><span>Import existing material</span></a>`,
    hidden: Boolean(paged.length),
  });

  const newEntryMenuItemsHtml = [
    ...ENTRY_TYPES.map(
      (t) =>
        `<a role="menuitem" data-c="Button" href="/admin/entries/new?type=${encodeURIComponent(t.value)}" class="lp-btn lp-btn-quiet lp-btn-sm lp-menu-item"><span>${escapeHtml(t.label)}</span></a>`
    ),
    `<div class="lp-menu-divider" role="separator"></div>`,
    `<a id="btn-entries-import" role="menuitem" data-c="Button" href="/admin/entries/import" class="lp-btn lp-btn-quiet lp-btn-sm lp-menu-item"><span>Import existing material</span></a>`,
  ].join('\n');

  const bodyHtml = `
  ${renderPageNotice({ id: 'entries-offline-banner', tone: 'warn', message: ENTRIES_LIST_STRINGS.states.offline, hidden: true })}
  ${renderPageNotice({ id: 'entries-error-banner', tone: 'danger', message: ENTRIES_LIST_STRINGS.states.error, hidden: !options.simulateError })}
  ${renderPageNotice({ id: 'entries-loading-banner', tone: 'info', message: ENTRIES_LIST_STRINGS.states.loading, hidden: true })}

  <div class="lp-stack lp-gap-related">
    <div class="lp-entries-cta-row">
      <button type="button" id="btn-entries-new" data-c="Button" class="lp-btn lp-btn-primary lp-btn-md" aria-haspopup="menu" aria-expanded="false" aria-controls="entries-new-menu">
        <span>${escapeHtml(ENTRIES_LIST_STRINGS.newEntryLabel)}</span>
        ${renderIcon('chevron-down', 16)}
      </button>
      <div id="entries-new-menu" data-c="Overlay" data-overlay="true" role="menu" aria-label="${escapeHtml(ENTRIES_LIST_STRINGS.newEntryLabel)}" class="lp-popover-menu" hidden>
        ${newEntryMenuItemsHtml}
      </div>
    </div>

    <div class="lp-entries-toolbar">
      <div class="lp-entries-search-group">
        ${renderField({
          kind: 'input',
          id: 'entries-search',
          name: 'search',
          label: ENTRIES_LIST_STRINGS.filters.searchLabel,
          placeholder: ENTRIES_LIST_STRINGS.filters.searchPlaceholder,
        })}
      </div>
      <div class="lp-entries-filter-group">
        ${renderField({
          kind: 'select',
          id: 'entries-filter-state',
          name: 'filterState',
          label: ENTRIES_LIST_STRINGS.filters.stateLabel,
          options: [
            { value: 'all', label: ENTRIES_LIST_STRINGS.filters.stateAll },
            { value: 'private', label: ENTRIES_LIST_STRINGS.filters.stateDraft },
            { value: 'unlisted', label: ENTRIES_LIST_STRINGS.filters.stateUnlisted },
            { value: 'public', label: ENTRIES_LIST_STRINGS.filters.statePublic },
          ],
        })}
      </div>
      <div class="lp-entries-filter-group">
        ${renderField({
          kind: 'select',
          id: 'entries-filter-type',
          name: 'filterType',
          label: ENTRIES_LIST_STRINGS.filters.typeLabel,
          value: activeTypeFilter,
          options: [
            { value: 'all', label: ENTRIES_LIST_STRINGS.filters.typeAll },
            ...ENTRY_TYPES.map((t) => ({ value: t.value, label: t.label })),
          ],
        })}
      </div>
    </div>

    ${emptyStateHtml}
    ${renderList({ id: 'entries-list-region', variant: 'interactive', itemsHtml: rowsHtml })}
  </div>

  <nav id="entries-pagination" aria-label="Pagination" data-current-page="${page}" data-total-pages="${totalPages}" class="lp-entries-pagination${totalPages <= 1 ? ' lp-is-hidden' : ''}"${totalPages <= 1 ? ' hidden' : ''}>
    <button type="button" id="btn-entries-prev" data-c="Button" class="lp-btn lp-btn-secondary lp-btn-icon" aria-label="${escapeHtml(ENTRIES_LIST_STRINGS.pagination.prev)}" title="${escapeHtml(ENTRIES_LIST_STRINGS.pagination.prev)}"${page <= 1 ? ' disabled' : ''}>${renderIcon('chevron-left', 20)}</button>
    <span id="entries-page-summary" data-c="Text" data-variant="description" class="lp-entries-pagination-summary">
      <span class="lp-entries-pagination-regular">${escapeHtml(ENTRIES_LIST_STRINGS.pagination.summary(page, totalPages, total))}</span>
      <span class="lp-entries-pagination-compact">${escapeHtml(ENTRIES_LIST_STRINGS.pagination.compactSummary(page, totalPages))}</span>
    </span>
    <button type="button" id="btn-entries-next" data-c="Button" class="lp-btn lp-btn-secondary lp-btn-icon" aria-label="${escapeHtml(ENTRIES_LIST_STRINGS.pagination.next)}" title="${escapeHtml(ENTRIES_LIST_STRINGS.pagination.next)}"${page >= totalPages ? ' disabled' : ''}>${renderIcon('chevron-right', 20)}</button>
  </nav>

  ${deleteDialogHtml}
  ${ENTRIES_LIST_SCRIPT}`;

  const content = renderPageTemplate({
    title: ENTRIES_LIST_STRINGS.heading,
    description: ENTRIES_LIST_STRINGS.lead,
    archetype: 'list',
    bodyHtml,
  });

  return renderAdminShell(ENTRIES_LIST_STRINGS.pageTitle, '/admin/entries', content, {
    nonce: options.nonce,
    siteName: options.siteName,
    answeringEnabled: options.answeringEnabled,
  });
}
