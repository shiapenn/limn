import { describe, expect, it } from 'vitest';
import { renderAdminEntriesListPage } from './list.js';

const mockEntries = [
  { id: 'e1', title: 'Alpha Project', slug: 'alpha', profile: 'work', visibility: 'public', structureLevel: 'L3' },
  { id: 'e2', title: 'Beta Note', slug: 'beta', profile: 'note', visibility: 'private', structureLevel: 'L1' },
];

const mockClient = {
  entries: { list: async () => ({ entries: mockEntries }) },
  listEntries: async () => mockEntries,
} as any;

const emptyClient = {
  entries: { list: async () => ({ entries: [] }) },
  listEntries: async () => [],
} as any;

describe('WP-16.3 / R10-04 Admin Entries List Page', () => {
  it('renders rows with state chips, pagination, and zero inline styles (D-MIN: no meter or row menu)', async () => {
    const html = await renderAdminEntriesListPage(mockClient, { page: 1, limit: 1 });
    expect(html).toContain('data-entry-row="e1"');
    expect(html).not.toContain('data-entry-row="e2"');
    expect(html).toContain('Page 1 of 2 · 2 total');
    expect(html).not.toContain('class="lp-structure-meter"');
    expect(html).not.toContain('class="lp-row-menu-btn"');
    expect(html).toContain('id="entries-delete-dialog"');
    expect(html).not.toMatch(/\bstyle\s*=/);
  });

  it('renders empty and error states cleanly without standalone Import existing material CTA (D2)', async () => {
    const emptyHtml = await renderAdminEntriesListPage(emptyClient);
    expect(emptyHtml).toContain('No matching entries');
    expect(emptyHtml).not.toContain('id="btn-entries-empty-import"');
    expect(emptyHtml).not.toContain('Import existing material');
    const errorHtml = await renderAdminEntriesListPage(emptyClient, { simulateError: true });
    expect(errorHtml).toContain('id="entries-error-banner"');
    expect(errorHtml).not.toContain('id="entries-error-banner" class="lp-page-notice lp-notice-danger" hidden');
  });

  it('renders New entry dropdown with only Add and Import separated by clean divider, and omits standalone Import nav item (D2)', async () => {
    const html = await renderAdminEntriesListPage(mockClient);
    expect(html).toContain('id="btn-entries-add"');
    expect(html).toContain('href="/admin/entries/new"');
    expect(html).toContain('<span>Add</span>');
    expect(html).toContain('id="btn-entries-import"');
    expect(html).toContain('href="/admin/entries/import"');
    expect(html).toContain('<span>Import</span>');
    expect(html).toContain('<hr class="lp-menu-separator" role="separator" />');
    expect(html).not.toContain('lp-menu-item-separated');
    expect(html).not.toContain('/admin/entries/new?type=');
    expect(html).not.toContain('Import existing material');
    // Standalone Import nav item removed from launcher
    expect(html).not.toContain('href="/admin/entries/import" class="lp-launcher-item');
  });

  it('sorts entries by most recently edited (updated_at / latest revision written_at DESC) by default (D2)', async () => {
    const datedEntries = [
      { id: 'older', title: 'Older Entry', slug: 'older', profile: 'case-study', visibility: 'public', created_at: '2025-01-01T00:00:00.000Z' },
      { id: 'edited-last', title: 'Edited Most Recently', slug: 'edited-last', profile: 'freeform', visibility: 'private', created_at: '2024-01-01T00:00:00.000Z' },
      { id: 'middle', title: 'Middle Entry', slug: 'middle', profile: 'build', visibility: 'unlisted', created_at: '2025-06-01T00:00:00.000Z' },
    ];
    const revisions: Record<string, string> = {
      older: '2025-02-01T00:00:00.000Z',
      'edited-last': '2026-11-15T12:00:00.000Z',
      middle: '2026-01-10T08:00:00.000Z',
    };
    const repoClient = {
      listEntries: async () => datedEntries,
      getEntry: async (id: string) => ({
        entry: datedEntries.find((e) => e.id === id),
        currentRevision: { written_at: revisions[id] },
      }),
    } as any;

    const html = await renderAdminEntriesListPage(repoClient);
    const idxEditedLast = html.indexOf('data-entry-row="edited-last"');
    const idxMiddle = html.indexOf('data-entry-row="middle"');
    const idxOlder = html.indexOf('data-entry-row="older"');
    expect(idxEditedLast).toBeGreaterThan(-1);
    expect(idxMiddle).toBeGreaterThan(idxEditedLast);
    expect(idxOlder).toBeGreaterThan(idxMiddle);
  });
});
