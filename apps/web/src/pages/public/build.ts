import { resolveEntrySection } from "@limn/core";
import { adaptDataSource, type WebDataClient } from "../../lib/data-source.js";
import { escapeHtml, sanitizeHttpUrl } from "../../lib/html.js";
import { renderLayout } from "../../layouts/public-shell.js";
import { renderNotFoundPage } from "./not-found.js";
import { renderEntryDetailPage } from "./entry.js";
import { STRINGS_EN } from "../../strings.js";

function renderBuildCtasHtml(buildMeta: any): string {
  if (!buildMeta || typeof buildMeta !== 'object') return '';
  const links: string[] = [];
  if (buildMeta.primaryCta?.label && buildMeta.primaryCta?.url) {
    const safeUrl = sanitizeHttpUrl(buildMeta.primaryCta.url);
    if (safeUrl) {
      links.push(`<a href="${escapeHtml(safeUrl)}" class="btn btn-primary" rel="noopener noreferrer">${escapeHtml(buildMeta.primaryCta.label)}</a>`);
    }
  }
  if (buildMeta.secondaryCta?.label && buildMeta.secondaryCta?.url) {
    const safeUrl = sanitizeHttpUrl(buildMeta.secondaryCta.url);
    if (safeUrl) {
      links.push(`<a href="${escapeHtml(safeUrl)}" class="btn btn-secondary" rel="noopener noreferrer">${escapeHtml(buildMeta.secondaryCta.label)}</a>`);
    }
  }
  return links.length > 0 ? `<div class="pub-row pub-mt-md">${links.join('\n')}</div>` : '';
}

export async function renderBuildVenturePage(
  repo: WebDataClient,
  slug: string
): Promise<{ status: number; html: string }> {
  repo = adaptDataSource(repo);
  const entryRes = await repo.getEntryBySlug(slug);
  if (entryRes && entryRes.currentRevision && entryRes.entry.visibility === 'public') {
    const entry = entryRes.entry;
    if (resolveEntrySection(entry.profile).id === 'build') {
      const bm = entry.build_meta;
      const ctasHtml = renderBuildCtasHtml(bm);
      const statusChip = bm?.status
        ? `<span class="chip">Status: <strong>${escapeHtml(bm.status)}</strong></span>`
        : '';
      const coverHtml =
        bm?.cover?.uri
          ? bm.cover.kind === 'video'
            ? `<video class="pub-media-video" controls preload="metadata" src="${escapeHtml(bm.cover.uri)}"></video>`
            : `<img class="pub-media-img" src="${escapeHtml(bm.cover.uri)}" alt="${escapeHtml(bm.cover.alt || entry.title)}" />`
          : '';
      const bodyText = entryRes.currentRevision.body_md || bm?.description || '';

      const content = `
        <article class="reading-column pub-m-0">
          <div class="pub-mb-md">
            <a href="/build" class="btn btn-secondary">← Back to Build</a>
          </div>
          <header class="pub-mb-md">
            <div class="pub-row-between">
              <h1 class="pub-m-0">${escapeHtml(entry.title)}</h1>
              ${statusChip}
            </div>
            ${coverHtml}
            <p class="pub-muted">${escapeHtml(bodyText)}</p>
            ${ctasHtml}
          </header>

          <div class="pub-mt-md">
            <a href="/?ask=1&scope=${encodeURIComponent(entry.slug)}" class="btn">${escapeHtml(STRINGS_EN.build.askAboutBuild)}</a>
          </div>
        </article>
      `;

      return {
        status: 200,
        html: renderLayout(entry.title, `/build/${entry.slug}`, content, {
          askEntryContext: {
            title: entry.title,
            href: `/build/${entry.slug}`,
            slug: entry.slug,
            facets: [],
          },
        }),
      };
    }
    return renderEntryDetailPage(repo, slug, 'article', undefined, '/build');
  }

  return {
    status: 404,
    html: renderNotFoundPage(`Build project "${escapeHtml(slug)}" not found`, '/build'),
  };
}

export async function renderBuildPage(repo: WebDataClient): Promise<string> {
  repo = adaptDataSource(repo);
  const allPublic = await repo.listEntries({ visibility: ['public'] });
  const buildEntries = allPublic.filter((e) => resolveEntrySection(e.profile).id === 'build');

  const buildBlocks = await Promise.all(
    buildEntries.map(async (entry) => {
      const full = await repo.getEntry(entry.id);
      const bm = entry.build_meta;
      const summary = bm?.description || full?.currentRevision?.body_md || '';
      const statusChip = bm?.status
        ? `<span class="chip">Status: <strong>${escapeHtml(bm.status)}</strong></span>`
        : '';
      const ctasHtml = renderBuildCtasHtml(bm);

      return `<section class="pub-section pub-mb-md" data-build-slug="${escapeHtml(entry.slug)}">
        <div class="pub-row-between">
          <h2 class="pub-m-0">
            <a href="/build/${escapeHtml(entry.slug)}">${escapeHtml(entry.title)}</a>
          </h2>
          ${statusChip}
        </div>
        <p>${escapeHtml(summary)}</p>
        ${ctasHtml}
      </section>`;
    })
  );

  const content = `
    <h1 class="pub-m-0">Build</h1>
    <p class="pub-muted pub-m-0">Things I've shipped and keep improving, with a log of how each one changed.</p>
    ${
      buildBlocks.length > 0
        ? buildBlocks.join('\n')
        : `
      <div class="empty-state pub-empty pub-mt-md">
        <p class="pub-m-0">${escapeHtml(STRINGS_EN.build.emptyTitle)}</p>
        <p class="pub-muted pub-m-0">${escapeHtml(STRINGS_EN.build.emptyBody)}</p>
        <div class="pub-row">
          <a href="/work" class="btn btn-secondary">Explore Technical Work</a>
          <a href="/?ask=1" class="btn">Ask</a>
        </div>
      </div>
    `
    }
  `;

  return renderLayout('Build', '/build', content);
}
