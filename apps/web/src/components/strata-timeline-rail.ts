import { resolveEntrySection, resolveRevisionAsOf } from "@limn/core";
import { adaptDataSource, type WebDataClient } from "../lib/data-source.js";
import { escapeHtml, parseAsOfDate } from "../lib/html.js";
import { formatMonthYear } from "../strings.js";

export type StrataSection = 'work' | 'writing' | 'build';

export interface StrataEntryNode {
  id: string;
  slug: string;
  title: string;
  profile: string;
  section: StrataSection;
  year: number;
  month: number;
  yearMonth: string;
  shortDate: string;
  isoDate: string;
  asOfParam: string;
}

export interface StrataBucket {
  yearMonth: string;
  count: number;
  titles: string[];
  slugs: string[];
  profiles: string[];
  ventureIds: string[];
}

export interface StrataTimelineData {
  allMonths: string[];
  buckets: Record<string, StrataBucket>;
  entries: StrataEntryNode[];
  visibleSlugs: Set<string> | null;
  asOfInfo: ReturnType<typeof parseAsOfDate>;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SPACING_TIERS = [16, 24, 32, 40, 48, 64, 80, 96, 112, 120] as const;

export function resolveStrataSection(profile: string): StrataSection {
  return resolveEntrySection(profile).id;
}

function quantizeSpacingTier(months: number): number {
  const target = Math.max(16, Math.min(120, Math.round(16 + months * 4)));
  return SPACING_TIERS.reduce<number>((best, t) => (Math.abs(target - t) < Math.abs(target - best) ? t : best), SPACING_TIERS[0]);
}

function renderMarkerSvg(shape: 'circle' | 'diamond' | 'square', filled: boolean): string {
  const fill = filled ? 'currentColor' : 'var(--pub-color-surface-paper)';
  if (shape === 'square') {
    return `<svg class="pub-strata-marker-svg" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><rect x="2" y="2" width="8" height="8" rx="1" fill="${fill}" stroke="currentColor" stroke-width="1.75"/></svg>`;
  }
  if (shape === 'diamond') {
    return `<svg class="pub-strata-marker-svg" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><polygon points="6,1.2 10.8,6 6,10.8 1.2,6" fill="${fill}" stroke="currentColor" stroke-width="1.75"/></svg>`;
  }
  return `<svg class="pub-strata-marker-svg" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><circle cx="6" cy="6" r="4.2" fill="${fill}" stroke="currentColor" stroke-width="1.75"/></svg>`;
}

export function formatGapLabel(months: number): string {
  if (months >= 24 && months % 12 === 0) return `${months / 12} years`;
  if (months === 12) return '1 year';
  return `${months} months`;
}

export function bandAsOfForYm(ym: string): string {
  const [yearStr, monthStr] = ym.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${ym}-${String(lastDay).padStart(2, '0')}T23:59:59Z`;
}

export async function buildStrataTimelineData(
  repo: WebDataClient,
  asOfParam?: string | null
): Promise<StrataTimelineData> {
  repo = adaptDataSource(repo);
  const entries = await repo.listEntries({ visibility: ['public'] });
  const buckets: Record<string, StrataBucket> = {};
  const nodes: StrataEntryNode[] = [];
  const asOfInfo = parseAsOfDate(asOfParam);
  const visibleSlugs = asOfInfo && asOfInfo.valid ? new Set<string>() : null;

  for (const entry of entries) {
    const full = await repo.getEntry(entry.id);
    if (!full || !full.currentRevision) continue;
    const rev = full.currentRevision;
    const d = rev.valid_from ? new Date(rev.valid_from) : new Date(rev.written_at);
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;
    const ym = `${year}-${String(month).padStart(2, '0')}`;

    if (!buckets[ym]) {
      buckets[ym] = { yearMonth: ym, count: 0, titles: [], slugs: [], profiles: [], ventureIds: [] };
    }
    buckets[ym].count++;
    buckets[ym].titles.push(entry.title);
    buckets[ym].slugs.push(entry.slug);
    buckets[ym].profiles.push(entry.profile);

    nodes.push({
      id: entry.id,
      slug: entry.slug,
      title: entry.title,
      profile: entry.profile,
      section: resolveStrataSection(entry.profile),
      year,
      month,
      yearMonth: ym,
      shortDate: `${SHORT_MONTHS[month - 1] || 'Jan'} ${year}`,
      isoDate: d.toISOString(),
      asOfParam: bandAsOfForYm(ym),
    });

    if (asOfInfo && asOfInfo.valid && visibleSlugs) {
      const allRevs = typeof repo.getRevisions === 'function' ? await repo.getRevisions(entry.id) : [];
      const candidates = allRevs.length > 0 ? allRevs : [rev];
      if (resolveRevisionAsOf(candidates, asOfInfo.date)) visibleSlugs.add(entry.slug);
    }
  }

  nodes.sort((a, b) => b.isoDate.localeCompare(a.isoDate));

  const populatedYms = Object.keys(buckets).sort();
  const today = new Date();
  const currentYm = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  let minYm = populatedYms[0] || currentYm;
  let maxYm = populatedYms[populatedYms.length - 1] || currentYm;
  if (currentYm > maxYm) maxYm = currentYm;
  if (asOfInfo && asOfInfo.valid) {
    const asOfYm = asOfInfo.raw.slice(0, 7);
    if (asOfYm < minYm) minYm = asOfYm;
    if (asOfYm > maxYm) maxYm = asOfYm;
  }

  const allMonths: string[] = [];
  let [y, m] = minYm.split('-').map(Number);
  const [endYear, endMonth] = maxYm.split('-').map(Number);
  while (y < endYear || (y === endYear && m <= endMonth)) {
    allMonths.push(`${y}-${String(m).padStart(2, '0')}`);
    if (++m > 12) { m = 1; y++; }
  }

  return { allMonths, buckets, entries: nodes, visibleSlugs, asOfInfo };
}

/**
 * Renders the vertical editorial strata <ol> inside the left Time rail (WP-19.1c V99, V107).
 * The semantic <ol> is itself the text-equivalent list (no separate list-view toggle).
 */
export function renderVerticalStrataRailHtml(
  data: StrataTimelineData | undefined,
  currentPath: string
): string {
  const safePath = currentPath && currentPath.startsWith('/') ? currentPath.split('?')[0] : '/';
  const asOfInfo = data?.asOfInfo ?? null;
  const isHistorical = Boolean(asOfInfo && asOfInfo.valid);
  const activeDateLabel = isHistorical && asOfInfo ? formatMonthYear(asOfInfo.raw) : 'Today';
  const entries = data?.entries ?? [];

  const returnNowHtml = isHistorical
    ? `<a id="pub-return-now" href="${escapeHtml(safePath)}" class="pub-text-btn pub-time-return">Return to now</a>`
    : '';

  const statusHtml = `<div class="pub-time-status">
    <span class="pub-time-status-label">Viewing this site as of</span>
    <p id="pub-time-status-date" class="pub-time-status-date">${escapeHtml(activeDateLabel)}</p>
    ${returnNowHtml}
  </div>`;

  if (entries.length === 0) {
    return `${statusHtml}
      <div class="pub-empty-state">Your timeline appears once you publish.</div>`;
  }

  const asOfYm = isHistorical && asOfInfo ? asOfInfo.raw.slice(0, 7) : null;
  let viewingIndex = -1;
  if (asOfYm) {
    viewingIndex = entries.findIndex((e) => e.yearMonth <= asOfYm);
    if (viewingIndex === -1) viewingIndex = entries.length - 1;
  }

  const nowItemHtml = `<li class="pub-strata-item pub-strata-now-item" data-strata-node="now">
    <a href="${escapeHtml(`${safePath}?timeline=1`)}" class="pub-strata-link pub-strata-now-link"${!isHistorical ? ' aria-current="true" data-viewing="true"' : ''} data-strata-focusable="true">
      <span class="pub-strata-year" aria-hidden="true"></span>
      <span class="pub-strata-spine" aria-hidden="true"><span class="pub-strata-marker pub-strata-marker-now"></span></span>
      <span class="pub-strata-content"><span class="pub-strata-now-label">Now</span></span>
    </a>
  </li>`;

  let lastYear: number | null = null;
  const entryItemsHtml = entries
    .map((entry, idx) => {
      const showYear = entry.year !== lastYear;
      lastYear = entry.year;
      const prev = idx > 0 ? entries[idx - 1] : null;
      const gapMonths = prev ? Math.max(0, (prev.year - entry.year) * 12 + (prev.month - entry.month)) : 0;
      const tier = idx === 0 ? 16 : quantizeSpacingTier(gapMonths);
      const hasGapLabel = idx > 0 && gapMonths >= 6;
      const gapHtml = hasGapLabel
        ? `<div class="pub-strata-gap pub-strata-gap-${tier}" data-gap-months="${gapMonths}">
            <span class="pub-strata-year" aria-hidden="true"></span>
            <span class="pub-strata-gap-spine" aria-hidden="true"></span>
            <span class="pub-strata-gap-label">${escapeHtml(formatGapLabel(gapMonths))}</span>
          </div>`
        : '';

      const isViewing = idx === viewingIndex;
      const isAfterAsOf = Boolean(asOfYm && entry.yearMonth > asOfYm);
      const shape = entry.section === 'build' ? 'square' : entry.section === 'writing' ? 'diamond' : 'circle';
      const secLabel = entry.section === 'build' ? 'Build' : entry.section === 'writing' ? 'Writing' : 'Work';
      const metaText = `${secLabel} · ${entry.shortDate}${isViewing ? ' · Viewing' : ''}`;
      const href = `${safePath}?as_of=${encodeURIComponent(entry.asOfParam)}&timeline=1`;
      const itemGapClass = !hasGapLabel ? ` pub-strata-mt-${tier}` : '';

      return `<li class="pub-strata-item${itemGapClass}" data-strata-node="entry" data-ym="${entry.yearMonth}" data-section="${entry.section}" data-shape="${shape}" data-dimmed="${isAfterAsOf}">
        ${gapHtml}
        <a href="${escapeHtml(href)}" class="pub-strata-link${isViewing ? ' is-viewing' : ''}"${isViewing ? ' aria-current="true" data-viewing="true"' : ''} data-strata-focusable="true" data-asof="${escapeHtml(entry.asOfParam)}">
          <span class="pub-strata-year">${showYear ? entry.year : ''}</span>
          <span class="pub-strata-spine" aria-hidden="true"><span class="pub-strata-marker" data-shape="${shape}">${renderMarkerSvg(shape, isViewing)}</span></span>
          <span class="pub-strata-content">
            <span class="pub-strata-title">${escapeHtml(entry.title)}</span>
            <span class="pub-strata-meta">${escapeHtml(metaText)}</span>
          </span>
        </a>
      </li>`;
    })
    .join('\n');

  return `${statusHtml}
    <ol class="pub-strata-list" aria-label="Published timeline">
      ${nowItemHtml}
      ${entryItemsHtml}
    </ol>`;
}
