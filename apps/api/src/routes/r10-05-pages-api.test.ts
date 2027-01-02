import { describe, expect, it } from 'vitest';
import { InMemoryPortfolioRepository } from '@limn/db';
import { createApp } from '../app.js';

const BOOTSTRAP_TOKEN = 'test-bootstrap-token-r10-05';
const AUTH_HEADERS = {
  Authorization: `Bearer ${BOOTSTRAP_TOKEN}`,
  'Content-Type': 'application/json',
};

describe('R10-05 Pages & Revisions API (/api/v1/settings/pages)', () => {
  it('saves structured About/Now/Uses fields, creates revisions, blocks deleting Current, and deletes non-current revisions', async () => {
    const repo = new InMemoryPortfolioRepository();
    const { app } = createApp(repo, { bootstrapAdminToken: BOOTSTRAP_TOKEN });

    // Save revision 1
    const r1 = await app.fetch(
      new Request('http://localhost/api/v1/settings/pages/about', {
        method: 'PUT',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ about: 'Bio v1', now: 'Now v1', uses: 'Uses v1' }),
      })
    );
    expect(r1.status).toBe(200);
    const d1 = (await r1.json()) as any;
    expect(d1.updated).toBe(true);
    expect(d1.page.about).toBe('Bio v1');
    expect(d1.page.now).toBe('Now v1');
    expect(d1.page.uses).toBe('Uses v1');
    expect(d1.page.body_md).toBe('Bio v1');
    const rev1Id = d1.revisionId;

    // Save revision 2
    const r2 = await app.fetch(
      new Request('http://localhost/api/v1/settings/pages/about', {
        method: 'PUT',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ about: 'Bio v2', now: 'Now v2', uses: '' }),
      })
    );
    expect(r2.status).toBe(200);
    const d2 = (await r2.json()) as any;
    expect(d2.page.revisions).toHaveLength(2);
    const rev2Id = d2.revisionId;

    // Deleting current revision is rejected (400)
    const delCurrent = await app.fetch(
      new Request(`http://localhost/api/v1/settings/pages/about/revisions/${rev2Id}`, {
        method: 'DELETE',
        headers: AUTH_HEADERS,
      })
    );
    expect(delCurrent.status).toBe(400);

    // Deleting non-current revision succeeds (200)
    const delOlder = await app.fetch(
      new Request(`http://localhost/api/v1/settings/pages/about/revisions/${rev1Id}`, {
        method: 'DELETE',
        headers: AUTH_HEADERS,
      })
    );
    expect(delOlder.status).toBe(200);
    const delData = (await delOlder.json()) as any;
    expect(delData.deleted).toBe(true);
    expect(delData.revisions).toHaveLength(1);
    expect(delData.revisions[0].id).toBe(rev2Id);

    // Deleting already-deleted revision returns 404
    const delMissing = await app.fetch(
      new Request(`http://localhost/api/v1/settings/pages/about/revisions/${rev1Id}`, {
        method: 'DELETE',
        headers: AUTH_HEADERS,
      })
    );
    expect(delMissing.status).toBe(404);
  });

  it('persists Work, Writing, Build (masonryColumns 1-4), and Book site page configs and rejects invalid masonry values', async () => {
    const repo = new InMemoryPortfolioRepository();
    const { app } = createApp(repo, { bootstrapAdminToken: BOOTSTRAP_TOKEN });

    const badLow = await app.fetch(
      new Request('http://localhost/api/v1/settings/pages/build', {
        method: 'PUT',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ body_md: 'Builds', masonryColumns: 0 }),
      })
    );
    expect(badLow.status).toBe(400);

    const badHigh = await app.fetch(
      new Request('http://localhost/api/v1/settings/pages/build', {
        method: 'PUT',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ body_md: 'Builds', masonryColumns: 5 }),
      })
    );
    expect(badHigh.status).toBe(400);

    const okBuild = await app.fetch(
      new Request('http://localhost/api/v1/settings/pages/build', {
        method: 'PUT',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ body_md: 'Builds intro', masonryColumns: 4 }),
      })
    );
    expect(okBuild.status).toBe(200);

    for (const slug of ['work', 'writing', 'book']) {
      const res = await app.fetch(
        new Request(`http://localhost/api/v1/settings/pages/${slug}`, {
          method: 'PUT',
          headers: AUTH_HEADERS,
          body: JSON.stringify({ body_md: `${slug} intro copy` }),
        })
      );
      expect(res.status).toBe(200);
    }

    const pagesRes = await app.fetch(new Request('http://localhost/api/v1/settings/pages', { headers: AUTH_HEADERS }));
    const data = (await pagesRes.json()) as any;
    expect(data.pages.build.body_md).toBe('Builds intro');
    expect(data.pages.build.masonryColumns).toBe(4);
    expect(data.pages.work.body_md).toBe('work intro copy');
    expect(data.pages.writing.body_md).toBe('writing intro copy');
    expect(data.pages.book.body_md).toBe('book intro copy');
  });
});
