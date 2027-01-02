import { describe, it, expect } from 'vitest';
import { createApp } from '../app.js';
import { InMemoryPortfolioRepository } from '@limn/db';
import { base32ToHex } from '../auth/totp.js';
import { computeTotpCode } from '../auth/security.js';

async function setupAuthedApp() {
  const repo = new InMemoryPortfolioRepository();
  const { app } = createApp(repo);
  const setupRes = await app.request('/api/auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'owner', password: 'StrongPassword123!' }),
  });
  const setupData = await setupRes.json();
  const confirmRes = await app.request('/api/auth/totp/confirm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: computeTotpCode(base32ToHex(setupData.totpSecretBase32)) }),
  });
  const cookie = (confirmRes.headers.get('set-cookie') || '').split(';')[0];
  const { csrfToken } = await confirmRes.json();
  return { app, repo, cookie, csrfToken };
}

describe('R10-04 (D2): Entries most-recently-edited sorting & files-only batch import API', () => {
  it('sorts GET /api/entries by most recently edited (latest revision / update DESC) across edits and pagination', async () => {
    const { app, repo, cookie, csrfToken } = await setupAuthedApp();

    const { entry: e1 } = await repo.createEntry(
      { slug: 'first-created', title: 'First Created', profile: 'case-study', view: 'article', visibility: 'private', current_revision_id: null },
      { body_md: 'Initial body 1', body_hash: 'h1', temporal_level: 'exact', is_hindsight: false, written_at: '2025-01-01T10:00:00.000Z' }
    );
    const { entry: e2 } = await repo.createEntry(
      { slug: 'second-created', title: 'Second Created', profile: 'freeform', view: 'article', visibility: 'private', current_revision_id: null },
      { body_md: 'Initial body 2', body_hash: 'h2', temporal_level: 'exact', is_hindsight: false, written_at: '2025-06-01T10:00:00.000Z' }
    );
    const { entry: e3 } = await repo.createEntry(
      { slug: 'third-created', title: 'Third Created', profile: 'build', view: 'article', visibility: 'private', current_revision_id: null },
      { body_md: 'Initial body 3', body_hash: 'h3', temporal_level: 'exact', is_hindsight: false, written_at: '2025-09-01T10:00:00.000Z' }
    );

    // Edit e1 with a new revision so it becomes the most recently edited entry
    await repo.createRevision(e1.id, {
      body_md: 'Updated body 1 after edit',
      body_hash: 'h1-v2',
      temporal_level: 'exact',
      is_hindsight: false,
      written_at: '2026-10-01T12:00:00.000Z',
    });

    const listRes = await app.request('/api/entries?visibility=all&page=1&limit=10', {
      headers: { Cookie: cookie },
    });
    expect(listRes.status).toBe(200);
    const listData = await listRes.json();
    expect(listData.entries.map((e: any) => e.id)).toEqual([e1.id, e3.id, e2.id]);
    expect(listData.entries[0].updated_at).toBe('2026-10-01T12:00:00.000Z');

    // Now edit e2 via PUT /api/entries/:id (metadata edit) -> moves e2 to top
    const putRes = await app.request(`/api/entries/${encodeURIComponent(e2.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ title: 'Second Created (Renamed)' }),
    });
    expect(putRes.status).toBe(200);

    const afterPutRes = await app.request('/api/entries?visibility=all&page=1&limit=2', {
      headers: { Cookie: cookie },
    });
    expect(afterPutRes.status).toBe(200);
    const afterPutData = await afterPutRes.json();
    expect(afterPutData.entries.map((e: any) => e.id)).toEqual([e2.id, e1.id]);
    expect(afterPutData.total).toBe(3);
  });

  it('imports a Markdown file containing multiple --- horizontal rules as 1 entry intact and applies batch Settings', async () => {
    const { app, repo, cookie, csrfToken } = await setupAuthedApp();

    const mdWithRules = [
      '# Systems Architecture Retrospective',
      '',
      'Section one overview.',
      '',
      '---',
      '',
      '## Trade-offs',
      '',
      'Section two after first horizontal rule.',
      '',
      '---',
      '',
      '## Final Outcome',
      '',
      'Section three after second horizontal rule.',
    ].join('\n');

    const fd = new FormData();
    fd.append('files', new File([mdWithRules], 'retrospective.md', { type: 'text/markdown' }));

    const uploadRes = await app.request('/api/import/files', {
      method: 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken },
      body: fd,
    });
    expect(uploadRes.status).toBe(200);
    const uploadData = await uploadRes.json();
    expect(uploadData.errors).toEqual([]);
    expect(uploadData.documents).toHaveLength(1);
    expect(uploadData.documents[0].body_md).toContain('---');
    expect(uploadData.documents[0].body_md).toContain('Section three after second horizontal rule.');

    const batchRes = await app.request('/api/import/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({
        jobId: 'r10-04-batch-test',
        items: [
          {
            slug: 'systems-arch-retro',
            title: uploadData.documents[0].title,
            body_md: uploadData.documents[0].body_md,
          },
        ],
        settings: {
          visibility: 'unlisted',
          profile: 'decision-record',
          temporal_level: 'exact',
          valid_from: '2026-08-20T00:00:00.000Z',
          tags: ['architecture', 'retrospective'],
        },
      }),
    });
    expect(batchRes.status).toBe(201);
    const batchData = await batchRes.json();
    expect(batchData.importedCount).toBe(1);
    const importedEntry = batchData.entries[0].entry;
    const importedRev = batchData.entries[0].revision;

    expect(importedEntry.visibility).toBe('unlisted');
    expect(importedEntry.profile).toBe('decision-record');
    expect(importedRev.temporal_level).toBe('exact');
    expect(importedRev.valid_from).toBe('2026-08-20T00:00:00.000Z');
    // Both --- horizontal rules preserved inside the single entry
    expect((importedRev.body_md.match(/^---$/gm) || []).length).toBe(2);

    const facets = await repo.getFacetsForEntry(importedEntry.id);
    expect(facets.map((f) => f.value).sort()).toEqual(['architecture', 'retrospective']);
  });
});
