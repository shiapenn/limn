import { loadConfig } from "@living-portfolio/config";
import { escapeHtml } from "../../lib/html.js";
import { resolveOwnerDisplayName } from "../../lib/owner-name.js";
import { renderLayout } from "../../layouts/public-shell.js";
import { renderPublicEmptyState } from "./public-empty.js";
import { renderBookPage } from "./book.js";

export function renderStaticPage(
  page: 'now' | 'about' | 'uses' | 'book',
  queryParam?: string,
  settings?: Record<string, unknown>
): string {
  const cfg = loadConfig();
  const ownerDisplayName = resolveOwnerDisplayName(settings, cfg.PUBLIC_OWNER_NAME);
  const customBio =
    settings && typeof (settings as any).about?.bio === 'string'
      ? String((settings as any).about.bio).trim()
      : '';
  const effectiveBio = customBio || (cfg.PUBLIC_OWNER_BIO || '').trim();

  if (page === 'now') {
    return renderLayout(
      'Now',
      '/now',
      `<div class="reading-column">
        <h1>Now</h1>
        ${renderPublicEmptyState('about', 'Now')}
      </div>`
    );
  }
  if (page === 'about') {
    if (!effectiveBio) {
      return renderLayout(
        'About',
        '/about',
        `<div class="reading-column">
          <h1 class="pub-m-0">About</h1>
          ${renderPublicEmptyState('about')}
        </div>`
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
        <p>${escapeHtml(effectiveBio)}</p>
        ${forkNoticeHtml}
      </div>`
    );
  }
  if (page === 'uses') {
    return renderLayout(
      'Uses & Stack',
      '/uses',
      `<div class="reading-column">
        <h1>Tools &amp; Stack</h1>
        ${renderPublicEmptyState('about', 'Uses')}
      </div>`
    );
  }
  return renderBookPage(queryParam);
}
