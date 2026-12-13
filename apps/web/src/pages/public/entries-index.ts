import { computeStructureLevel, getProfile, isTemporallyValid } from "@living-portfolio/core";
import { adaptDataSource, type WebDataClient } from "../../lib/data-source.js";
import { escapeHtml, parseAsOfDate } from "../../lib/html.js";
import { renderLayout } from "../../layouts/public-shell.js";
import { renderEntryRow } from "../../components/index.js";
import { renderPublicEmptyState, renderPublicNoResultsState } from "./public-empty.js";
import { STRINGS_EN } from "../../strings.js";

export async function renderWorkOrWritingPage(
  repo: WebDataClient,
  mode: 'work' | 'writing',
  filterOutcome?: string,
  asOfParam?: string | null
): Promise<string> {
  repo = adaptDataSource(repo);
  const asOfInfo = parseAsOfDate(asOfParam);
  const entries = await repo.listEntries({ visibility: ['public'] });
  const rows: string[] = [];
  let totalSectionEntries = 0;
  const outcomeCounts = new Map<string, number>();

  for (const entry of entries) {
    if (mode === 'work' && entry.profile === 'freeform') continue;
    const full = await repo.getEntry(entry.id);
    if (!full || !full.currentRevision) continue;
    totalSectionEntries++;
    let rev = full.currentRevision;

    if (asOfInfo && asOfInfo.valid) {
      const allRevs = await repo.getRevisions(entry.id);
      const validRevs = allRevs
        .filter((r) => isTemporallyValid(r, asOfInfo.date).valid)
        .sort((a, b) => {
          const da = new Date(a.valid_from || a.written_at).getTime();
          const db = new Date(b.valid_from || b.written_at).getTime();
          return db - da;
        });
      if (validRevs.length === 0) continue;
      rev = validRevs[0];
    }

    const [facets, annotations, claims] = await Promise.all([
      repo.getFacetsForEntry(entry.id),
      repo.listAnnotationsForRevision(rev.id),
      repo.getClaimsForRevision(rev.id),
    ]);

    if (mode === 'work') {
      const seenForEntry = new Set<string>();
      for (const c of claims) {
        if (c.outcome_status && !seenForEntry.has(c.outcome_status)) {
          seenForEntry.add(c.outcome_status);
          outcomeCounts.set(c.outcome_status, (outcomeCounts.get(c.outcome_status) ?? 0) + 1);
        }
      }
      const entryOutcome = (entry as any).outcome as string | undefined;
      if (entryOutcome && !seenForEntry.has(entryOutcome)) {
        seenForEntry.add(entryOutcome);
        outcomeCounts.set(entryOutcome, (outcomeCounts.get(entryOutcome) ?? 0) + 1);
      }
    }

    if (filterOutcome && !claims.some((c) => c.outcome_status === filterOutcome) && (entry as any).outcome !== filterOutcome) {
      continue;
    }

    const level = computeStructureLevel({
      revision: rev,
      profile: getProfile(entry.profile),
      facets,
      annotations,
      claims,
    });
    const confirmedFacets = facets.filter((f) => f.status === 'confirmed');

    rows.push(
      renderEntryRow(entry, {
        basePath: mode === 'work' ? '/work' : '/writing',
        asOf: asOfInfo && asOfInfo.valid ? asOfInfo.raw : undefined,
        level,
        facets: confirmedFacets.map((f) => ({ key: f.key, value: f.value })),
      })
    );
  }

  const title = STRINGS_EN.publicSections[mode].label;
  const asOfParamQuery = asOfInfo && asOfInfo.valid ? `&as_of=${encodeURIComponent(asOfInfo.raw)}` : '';
  const asOfPrefixQuery = asOfInfo && asOfInfo.valid ? `?as_of=${encodeURIComponent(asOfInfo.raw)}` : '';

  // V132: Outcome tabs render ONLY when >= 1 published Work entry exists, derived from vocabulary.json outcomes present in data (with counts).
  const activeOutcomes = STRINGS_EN.outcomes.filter((o) => (outcomeCounts.get(o.value) ?? 0) > 0);
  const filterBar =
    mode === 'work' && totalSectionEntries > 0 && activeOutcomes.length > 0
      ? `<div class="pub-row pub-mb-md" role="navigation" aria-label="Filter by outcome">
          <span class="pub-muted">Outcome:</span>
          <a href="/work${asOfPrefixQuery}" class="chip${!filterOutcome ? ' active' : ''}">All (${totalSectionEntries})</a>
          ${activeOutcomes
            .map(
              (o) =>
                `<a href="/work?outcome=${encodeURIComponent(o.value)}${asOfParamQuery}" class="chip${filterOutcome === o.value ? ' active' : ''}">${escapeHtml(o.label)} (${outcomeCounts.get(o.value) ?? 0})</a>`
            )
            .join('\n          ')}
        </div>`
      : '';

  const hasFiltersActive = Boolean(filterOutcome || (asOfInfo && asOfInfo.valid));
  const emptyBlock =
    totalSectionEntries === 0
      ? renderPublicEmptyState(mode)
      : renderPublicNoResultsState(mode, `/${mode}`);

  const asOfBanner = asOfInfo && asOfInfo.valid && totalSectionEntries > 0
    ? `<div class="as-of-banner pub-mb-md" role="status">
         <span><strong>Viewing as of ${escapeHtml(asOfInfo.raw.slice(0, 10))}</strong> — Entries written after this date are excluded.</span>
         <a href="${mode === 'work' ? '/work' : '/writing'}">Reset to present</a>
       </div>`
    : '';

  const content = `
    <h1 class="pub-m-0">${escapeHtml(title)}</h1>
    ${totalSectionEntries > 0 ? `<p class="pub-muted pub-m-0">
      ${mode === 'work' ? 'Case studies, decisions and design projects, with the evidence behind them.' : "Everything I've published, newest first."}
    </p>` : ''}
    ${filterBar}
    ${asOfBanner}
    ${rows.length > 0 ? `
      <ul class="entry-list">
        ${rows.join('\n')}
      </ul>
    ` : (hasFiltersActive && totalSectionEntries > 0 ? renderPublicNoResultsState(mode, `/${mode}`) : emptyBlock)}
  `;

  return renderLayout(title, `/${mode}`, content);
}
