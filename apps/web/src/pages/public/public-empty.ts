import { escapeHtml } from '../../lib/html.js';
import { STRINGS_EN } from '../../strings.js';

export type PublicSectionKey = keyof typeof STRINGS_EN.publicSections;

/**
 * Unified public `empty` template (WP-19.1e V132).
 * Title: "Nothing published yet"
 * Description: "{Section} entries appear here once they are published."
 * Zero filters, zero outcome tabs, zero CTAs, zero cross-links, zero Ask buttons.
 */
export function renderPublicEmptyState(section: PublicSectionKey, customSectionLabel?: string): string {
  const sec = STRINGS_EN.publicSections[section];
  const label = (customSectionLabel && customSectionLabel.trim()) || sec.label;
  const title = STRINGS_EN.publicEmpty.title;
  const description = STRINGS_EN.publicEmpty.descriptionTemplate.replace('{Section}', label);
  return `<div data-c="EmptyState" data-empty-kind="empty" class="empty-state pub-empty pub-mt-md">
    <p class="pub-empty-title pub-m-0">${escapeHtml(title)}</p>
    <p class="pub-muted pub-m-0">${escapeHtml(description)}</p>
  </div>`;
}

/**
 * Unified public `no-results` template (WP-19.1e V132).
 * Title: "No {plural} match these filters" + Text "Clear filters".
 */
export function renderPublicNoResultsState(section: PublicSectionKey, clearHref: string): string {
  const sec = STRINGS_EN.publicSections[section];
  const title = STRINGS_EN.publicEmpty.noResultsTitleTemplate.replace('{plural}', sec.plural);
  return `<div data-c="EmptyState" data-empty-kind="no-results" class="empty-state pub-empty pub-mt-md">
    <p class="pub-empty-title pub-m-0">${escapeHtml(title)}</p>
    <div class="pub-empty-actions">
      <a href="${escapeHtml(clearHref)}" class="pub-text-btn">${escapeHtml(STRINGS_EN.publicEmpty.clearFilters)}</a>
    </div>
  </div>`;
}
