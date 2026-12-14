import { loadConfig } from "@limn/config";
import {
  computeStructureLevel,
  detectLaterThinking,
  getProfile,
} from "@limn/core";
import { adaptDataSource, type WebDataClient } from "../../lib/data-source.js";
import { escapeHtml } from "../../lib/html.js";
import { resolveOwnerDisplayName } from "../../lib/owner-name.js";
import { renderLayout } from "../../layouts/public-shell.js";
import { renderEntryRow } from "../../components/index.js";

function extractFirstSentence(bodyMd: string): string {
  const cleaned = bodyMd
    .replace(/#+\s+[^\n]+\n+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  // Split only on real sentence boundaries (punctuation followed by whitespace or end), never on decimals like bge-small-en-v1.5
  const match = /^(.+?[.!?])(?:\s|$)/.exec(cleaned);
  return match ? match[1] : cleaned;
}

export async function renderHomePage(repo: WebDataClient, settings?: Record<string, unknown>): Promise<string> {
  repo = adaptDataSource(repo);
  const publicEntries = await repo.listEntries({ visibility: ['public'] });
  const acceptedRelations = await repo.listAcceptedRelations();

  const homeSettings =
    settings && typeof settings.home === 'object' && settings.home !== null
      ? (settings.home as { statement?: string; featuredCount?: number; recentCount?: number; featuredSlugs?: string[] })
      : undefined;

  const featuredLimit = typeof homeSettings?.featuredCount === 'number' ? homeSettings.featuredCount : 3;
  const recentLimit = typeof homeSettings?.recentCount === 'number' ? homeSettings.recentCount : 10;

  async function renderEntriesList(entries: typeof publicEntries): Promise<string[]> {
    const rows = await Promise.all(
      entries.map(async (entry) => {
        const full = await repo.getEntry(entry.id);
        if (!full || !full.currentRevision) return null;
        const rev = full.currentRevision;
        const [facets, annotations, claims] = await Promise.all([
          repo.getFacetsForEntry(entry.id),
          repo.listAnnotationsForRevision(rev.id),
          repo.getClaimsForRevision(rev.id),
        ]);
        const level = computeStructureLevel({
          revision: rev,
          profile: getProfile(entry.profile),
          facets,
          annotations,
          claims,
        });
        const alerts = detectLaterThinking(
          claims.map((c) => ({ ...c, entry_id: entry.id, entry_slug: entry.slug })),
          acceptedRelations
        );
        const bodyText = rev.body_md || (rev as any).body || '';
        const summary = extractFirstSentence(bodyText);

        return renderEntryRow(entry, {
          basePath: '/work',
          level,
          isHindsight: rev.is_hindsight,
          hasLaterUpdates: alerts.length > 0,
          summary,
        });
      })
    );
    return rows.filter(Boolean) as string[];
  }

  const explicitFeatured = publicEntries.filter((e: any) => Boolean(e.featured));
  const featuredEntries = (explicitFeatured.length > 0 ? explicitFeatured : publicEntries).slice(0, Math.max(0, featuredLimit));
  const featuredIds = new Set(featuredEntries.map((e) => e.id));

  const pinnedEntries = publicEntries.filter((e: any) => Boolean(e.pinned));
  const recentEntries = publicEntries
    .filter((e) => !featuredIds.has(e.id) || publicEntries.length <= featuredEntries.length)
    .slice(0, Math.max(1, recentLimit));

  const [featuredRows, recentRows, pinnedRows] = await Promise.all([
    renderEntriesList(featuredEntries),
    renderEntriesList(recentEntries),
    renderEntriesList(pinnedEntries),
  ]);

  const cfg = loadConfig();
  const ownerDisplayName = resolveOwnerDisplayName(settings, cfg.PUBLIC_OWNER_NAME);
  const statementText = (homeSettings?.statement && homeSettings.statement.trim()) || cfg.PUBLIC_OWNER_STATEMENT;

  const featuredSectionHtml =
    featuredRows.length > 0
      ? `<section class="pub-home-section" data-home-section="featured" aria-labelledby="featured-heading">
          <div class="pub-row-between pub-mb-md">
            <h2 id="featured-heading" class="pub-m-0">Featured</h2>
          </div>
          <ul class="entry-list">
            ${featuredRows.join('\n')}
          </ul>
        </section>`
      : '';

  const recentSectionHtml = `<section class="pub-home-section" data-home-section="recent" aria-labelledby="recent-heading">
      <div class="pub-row-between pub-mb-md">
        <h2 id="recent-heading" class="pub-m-0">Recent</h2>
        <a href="/work">View all work (${publicEntries.length}) →</a>
      </div>
      ${
        recentRows.length > 0
          ? `<ul class="entry-list">
              ${recentRows.join('\n')}
            </ul>`
          : `<div class="empty-state pub-empty pub-mt-md">
              <p class="pub-m-0">No entries published yet</p>
              <p class="pub-muted pub-m-0">Published work, writing, and builds will appear here.</p>
            </div>`
      }
    </section>`;

  const pinnedSectionHtml =
    pinnedRows.length > 0
      ? `<section class="pub-home-section" data-home-section="pinned" aria-labelledby="pinned-heading">
          <div class="pub-row-between pub-mb-md">
            <h2 id="pinned-heading" class="pub-m-0">Pinned</h2>
          </div>
          <ul class="entry-list">
            ${pinnedRows.join('\n')}
          </ul>
        </section>`
      : '';

  const content = `
    <h1 class="visually-hidden">${escapeHtml(cfg.PUBLIC_SITE_NAME)} — ${escapeHtml(ownerDisplayName)}</h1>
    <section class="pub-home-section pub-home-statement" data-home-section="statement" aria-label="Introduction">
      <p class="owner-statement pub-m-0">
        ${escapeHtml(statementText)}
      </p>
    </section>
    ${featuredSectionHtml}
    ${recentSectionHtml}
    ${pinnedSectionHtml}
  `;

  return renderLayout('Home', '/', content);
}
