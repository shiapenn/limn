import { describe, it, expect } from 'vitest';
import { renderAdminInboxPage } from './inbox.js';

describe('renderAdminInboxPage', () => {
  it('applies S3 (lp-gap-related) spacing to the empty state so heading->body meets 16px D2 contract', async () => {
    const html = await renderAdminInboxPage({
      getEscalations: async () => [],
    });

    expect(html).toContain('id="inbox-empty"');
    expect(html).toContain('class="lp-empty-state lp-gap-related"');
    expect(html).toContain('data-c="SectionHeader" data-purpose="title"');
    expect(html).toContain('data-c="Text" data-variant="description" data-purpose="empty"');
  });

  it('renders interactive list items when pending escalations exist', async () => {
    const html = await renderAdminInboxPage({
      getEscalations: async () => [
        {
          id: 'esc-1',
          question: 'Should we split the billing worker?',
          status: 'pending',
          created_at: '2026-12-01T10:00:00Z',
        },
      ],
    });

    expect(html).toContain('id="inbox-list"');
    expect(html).toContain('data-inbox-row="esc-1"');
    expect(html).toContain('Should we split the billing worker?');
  });
});
