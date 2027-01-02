import { loadConfig } from "@limn/config";
import { escapeHtml, renderMarkdownToHtml } from "../../lib/html.js";
import { resolveOwnerDisplayName } from "../../lib/owner-name.js";
import { renderLayout } from "../../layouts/public-shell.js";
import { renderPublicEmptyState } from "./public-empty.js";
import { renderBookPage } from "./book.js";

function resolveAboutFields(
  settings?: Record<string, unknown>,
  envBio?: string
): { about: string; now: string; uses: string } {
  const pagesObj =
    settings && typeof (settings as any).pages === 'object' && (settings as any).pages !== null
      ? ((settings as any).pages as Record<string, any>)
      : {};
  const aboutRec =
    pagesObj.about && typeof pagesObj.about === 'object' ? (pagesObj.about as Record<string, any>) : {};

  const rawAbout =
    typeof aboutRec.about === 'string'
      ? aboutRec.about.trim()
      : typeof aboutRec.body_md === 'string'
        ? aboutRec.body_md.trim()
        : '';
  const legacyBio =
    settings && typeof (settings as any).about?.bio === 'string'
      ? String((settings as any).about.bio).trim()
      : '';
  const about = rawAbout || legacyBio || (envBio || '').trim();

  const now =
    typeof aboutRec.now === 'string'
      ? aboutRec.now.trim()
      : typeof pagesObj.now?.body_md === 'string'
        ? String(pagesObj.now.body_md).trim()
        : '';

  const uses =
    typeof aboutRec.uses === 'string'
      ? aboutRec.uses.trim()
      : typeof pagesObj.uses?.body_md === 'string'
        ? String(pagesObj.uses.body_md).trim()
        : '';

  return { about, now, uses };
}

export function renderStaticPage(
  page: 'now' | 'about' | 'uses' | 'book',
  queryParam?: string,
  settings?: Record<string, unknown>
): string {
  const cfg = loadConfig();
  const ownerDisplayName = resolveOwnerDisplayName(settings, cfg.PUBLIC_OWNER_NAME);

  if (page === 'book') {
    return renderBookPage(queryParam);
  }

  // Public /now and /uses routes are retired (V60); their content lives on /about.
  const { about, now, uses } = resolveAboutFields(settings, cfg.PUBLIC_OWNER_BIO);
  if (!about && !now && !uses) {
    return renderLayout(
      'About',
      '/about',
      `<h1 class="pub-m-0">About</h1>
      ${renderPublicEmptyState('about')}`
    );
  }

  const sections: string[] = [];
  if (about) {
    sections.push(`<section data-about-section="about">${renderMarkdownToHtml(about)}</section>`);
  }
  if (now) {
    sections.push(
      `<section data-about-section="now" class="pub-mt-md"><h2>Now</h2>${renderMarkdownToHtml(now)}</section>`
    );
  }
  if (uses) {
    sections.push(
      `<section data-about-section="uses" class="pub-mt-md"><h2>Uses</h2>${renderMarkdownToHtml(uses)}</section>`
    );
  }

  const forkNoticeHtml = cfg.PUBLIC_UNOFFICIAL_FORK_NOTICE
    ? `<p class="unofficial-fork-slot" data-slot="unofficial-fork-notice"><em>${escapeHtml(cfg.PUBLIC_UNOFFICIAL_FORK_NOTICE)}</em></p>`
    : '';

  return renderLayout(
    'About',
    '/about',
    `<div class="reading-column">
      <h1>About ${escapeHtml(ownerDisplayName)}</h1>
      ${sections.join('\n      ')}
      ${forkNoticeHtml}
    </div>`
  );
}
