import { loadConfig } from "@living-portfolio/config";
import {
  CORE_CSS_FILENAME,
  DEFAULT_ACCENT_CSS_FILENAME,
  PUBLIC_FONT_PRELOAD_HTML,
  renderThemeToggle,
  THEME_TOGGLE_CLIENT_SCRIPT,
} from "@living-portfolio/ui-core";
import { FOOTER_FIT_TEXT_SCRIPT, PUBLIC_CSS_FILENAME } from "@living-portfolio/ui-public";
import { escapeHtml, parseAsOfDate, sanitizeHttpUrl } from "../lib/html.js";
import { CSRF_CLEAR_SCRIPT } from "../lib/admin-api-client.js";
import { resolveOwnerDisplayName } from "../lib/owner-name.js";
import {
  getCurrentPublicFrameContext,
  type AskEntryContext,
} from "../lib/public-frame-context.js";
import {
  ICON_MENU,
  ICON_RSS,
  PUBLIC_SHELL_INTERACTION_SCRIPT,
  renderAskPanelHtml,
  renderCornerTogglesHtml,
  renderMenuSheetHtml,
  renderTimeBannerHtml,
  renderTimeRailPanelHtml,
} from "./public-panels.js";

export interface RenderLayoutOptions {
  nonce?: string;
  headSlot?: string;
  headerSlot?: string;
  footerSlot?: string;
  clientScript?: string;
  askEntryContext?: AskEntryContext;
  asOfParam?: string | null;
}

export function renderLayout(
  title: string,
  activePath: string,
  mainContentHtml: string,
  options?: RenderLayoutOptions
): string {
  const cfg = loadConfig();
  const rawFrameCtx = getCurrentPublicFrameContext();
  const frameCtx =
    options?.asOfParam && !rawFrameCtx?.asOfParam
      ? { ...rawFrameCtx, asOfParam: options.asOfParam }
      : rawFrameCtx;
  const navItems = [
    { href: '/about', label: 'About' },
    { href: '/work', label: 'Work' },
    { href: '/writing', label: 'Writing' },
    { href: '/build', label: 'Build' },
    { href: '/book', label: 'Book' },
  ];

  const navHtml = navItems
    .map(
      (item) =>
        `<a href="${item.href}"${activePath === item.href || (item.href !== '/' && activePath.startsWith(item.href)) ? ' aria-current="page"' : ''} class="pub-nav-link">${item.label}</a>`
    )
    .join('\n          ');

  const safeLogoUrl = sanitizeHttpUrl(cfg.PUBLIC_SITE_LOGO_URL);
  // V62: Owner name comes from the resolver and cannot be removed by configuration
  const ownerName = resolveOwnerDisplayName(undefined, cfg.PUBLIC_OWNER_NAME);
  const brandHtml = safeLogoUrl
    ? `<img src="${escapeHtml(safeLogoUrl)}" alt="${escapeHtml(ownerName)}" width="24" height="24" class="pub-brand-logo" />${escapeHtml(ownerName)}`
    : escapeHtml(ownerName);

  const stagingBannerHtml =
    cfg.DEPLOYMENT_CLASS === 'staging'
      ? `<div class="as-of-banner pub-staging-banner" data-banner="staging-synthetic-only" role="status"><strong>Staging: synthetic data only.</strong></div>`
      : '';

  const robotsMetaHtml =
    cfg.DEPLOYMENT_CLASS === 'staging'
      ? '  <meta name="robots" content="noindex, nofollow" />\n'
      : '';

  const unofficialForkSlotHtml = cfg.PUBLIC_UNOFFICIAL_FORK_NOTICE
    ? `<div class="unofficial-fork-slot pub-fork-notice" data-slot="unofficial-fork-notice">${escapeHtml(cfg.PUBLIC_UNOFFICIAL_FORK_NOTICE)}</div>`
    : '';

  const isHistorical = Boolean(frameCtx?.strataTimelineData?.asOfInfo?.valid || parseAsOfDate(frameCtx?.asOfParam)?.valid);
  const timeBannerHtml = renderTimeBannerHtml(frameCtx, activePath);
  const nonceAttr = options?.nonce ? ` nonce="${escapeHtml(options.nonce)}"` : '';

  let safeMainContent = mainContentHtml;
  if (options?.nonce) {
    safeMainContent = safeMainContent.replace(
      /<script\b(?![^>]*\bnonce=)([^>]*)>/gi,
      `<script nonce="${escapeHtml(options.nonce)}"$1>`
    );
  }

  const headSlotHtml = options?.headSlot ? `  ${options.headSlot}\n` : '';
  const headerSlotHtml = options?.headerSlot ? `    ${options.headerSlot}\n` : '';
  const footerSlotHtml = options?.footerSlot ? `    ${options.footerSlot}\n` : '';
  const isAdmin = activePath.startsWith('/admin') && activePath !== '/admin/login' && activePath !== '/admin/setup';

  return `<!DOCTYPE html>
<html lang="en" data-lang="public" class="pub-root-lock">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
${robotsMetaHtml}${headSlotHtml}  <title>${escapeHtml(title)} — ${escapeHtml(cfg.PUBLIC_SITE_NAME)}</title>
  ${PUBLIC_FONT_PRELOAD_HTML}
  <link rel="stylesheet" href="/assets/css/${CORE_CSS_FILENAME}" />
  <link rel="stylesheet" href="/assets/css/${PUBLIC_CSS_FILENAME}" />
  <link rel="stylesheet" href="/assets/css/${DEFAULT_ACCENT_CSS_FILENAME}" />
${options?.nonce ? `  <style${nonceAttr}>/* public-pack-csp-nonce */</style>\n` : ''}</head>
<body>
  <a href="#main-content" class="skip-link">Skip to main content</a>
  ${stagingBannerHtml}
  ${renderMenuSheetHtml(activePath)}
  <div class="pub-frame" id="pub-frame" data-timeline-open="false" data-ask-open="false" data-past="${isHistorical ? 'true' : 'false'}" data-travelling="false">
    ${renderTimeRailPanelHtml(frameCtx, activePath)}
    <div class="pub-frame-story">
      ${timeBannerHtml}
      <header class="site-header pub-header">
${headerSlotHtml}        <nav class="site-nav pub-nav" aria-label="Primary navigation">
          <div class="pub-header-leading">
            <a href="/" class="site-brand"${activePath === '/' ? ' aria-current="page"' : ''}>${brandHtml}</a>
          </div>
          <div class="nav-links pub-nav-links" id="pub-nav-menu">
            ${navHtml}
            ${renderThemeToggle({ id: 'header-theme-toggle', className: 'pub-icon-btn pub-theme-btn', showMenuLabel: true })}
            ${isAdmin ? `<button type="button" class="btn btn-secondary" id="btn-admin-logout">Sign out</button>` : ''}
          </div>
          <div class="pub-header-trailing">
            <button type="button" id="pub-menu-btn" class="pub-icon-btn pub-menu-btn" aria-label="Menu" aria-expanded="false" aria-controls="pub-nav-menu" title="Menu">${ICON_MENU}</button>
          </div>
        </nav>
      </header>
      <div class="pub-scroller" id="pub-scroller">
        <main class="site-main pub-main" id="main-content">
          ${safeMainContent}
        </main>
        <footer class="site-footer pub-footer">
${footerSlotHtml}          <div class="pub-footer-top">
            <span class="pub-footer-copyright">© 2026 ${escapeHtml(ownerName)}</span>
            <div class="pub-footer-utils">
              <a href="/rss.xml" class="pub-icon-btn pub-rss-link" aria-label="RSS feed" title="RSS feed">${ICON_RSS}</a>
              ${renderThemeToggle({ id: 'theme-toggle', className: 'pub-icon-btn' })}
            </div>
          </div>
          <p class="pub-footer-monument" data-c="Text" data-role="footer-monument"><span class="pub-footer-monument-text">${escapeHtml(ownerName)}</span></p>
          <hr class="pub-footer-divider" />
          <p class="pub-footer-attribution">Built with <a href="https://github.com/shiapenn/living-portfolio" rel="noopener noreferrer">Living Portfolio</a>, an open-source knowledge portfolio runtime created by shiapenn · <a href="https://github.com/shiapenn/living-portfolio/blob/main/LICENSE" rel="noopener noreferrer">Apache-2.0</a></p>
          ${unofficialForkSlotHtml}
        </footer>
      </div>
      <div class="pub-warp" id="pub-warp" data-c="TravelOverlay" aria-hidden="true">
        <div class="pub-warp-years"><span class="pub-warp-year-layer pub-warp-year-echo">2026</span><span class="pub-warp-year-layer pub-warp-year-echo">2026</span><span class="pub-warp-year-layer pub-warp-year-echo">2026</span><span class="pub-warp-year-layer">2026</span></div>
        <p class="pub-warp-month" id="pub-warp-month">December</p>
      </div>
    </div>
    ${renderAskPanelHtml(activePath, frameCtx, options?.askEntryContext)}
    ${renderCornerTogglesHtml(frameCtx)}
    <div id="pub-panel-scrim" class="pub-panel-scrim" hidden></div>
  </div>
  <script${nonceAttr}>
    (function() {
      const logoutBtn = document.getElementById('btn-admin-logout');
      if (logoutBtn) {
        logoutBtn.addEventListener('click', async function() {
          try {
            if (typeof window.apiClient === 'function') {
              await window.apiClient('/api/auth/logout', { method: 'POST' });
            }
          } catch (_) {}
          try {
            ${CSRF_CLEAR_SCRIPT}
            sessionStorage.removeItem('lp_legacy_recovery_used');
          } catch (_) {}
          window.location.href = '/admin/login';
        });
      }

      ${THEME_TOGGLE_CLIENT_SCRIPT}
      ${PUBLIC_SHELL_INTERACTION_SCRIPT}
      ${FOOTER_FIT_TEXT_SCRIPT}

      // WP-19.3b: loader only; the runtime is fetched when ?appearance=<pack> is set (zero default cost)
      (function() {
        var p = new URLSearchParams(window.location.search).get('appearance');
        if (!p || p === 'none' || !/^[a-z0-9-]+$/.test(p)) return;
        var s = document.createElement('script');
        s.src = '/assets/js/appearance-runtime.js';
        document.head.appendChild(s);
      })();

      document.addEventListener('click', function(ev) {
        const target = ev.target && ev.target.closest ? ev.target.closest('.pub-embed-load-btn') : null;
        if (!target) return;
        const gate = target.closest('.pub-embed-gate');
        if (!gate || gate.getAttribute('data-embed-state') === 'loaded') return;
        const src = gate.getAttribute('data-embed-src');
        const label = gate.getAttribute('data-embed-title') || 'Embedded video';
        if (!src) return;
        const iframe = document.createElement('iframe');
        iframe.className = 'pub-embed-frame';
        iframe.setAttribute('src', src);
        iframe.setAttribute('title', label);
        iframe.setAttribute('referrerpolicy', 'no-referrer');
        iframe.setAttribute('allow', 'fullscreen');
        iframe.setAttribute('allowfullscreen', '');
        gate.innerHTML = '';
        gate.setAttribute('data-embed-state', 'loaded');
        gate.appendChild(iframe);
      });
    })();
  </script>
${options?.clientScript ? `  <script type="module" src="${escapeHtml(options.clientScript)}"${nonceAttr}></script>\n` : ''}</body>
</html>`;
}
