import { loadConfig } from "@limn/config";
import {
  ACCENT_STEPS,
  ACCENT_VAR_PREFIX,
  CORE_CSS_FILENAME,
  DEFAULT_ACCENT_CSS_FILENAME,
  DEFAULT_PUBLIC_THEME_PACK,
  DENSITY_PROXIMITY_TABLES,
  generateAccentRamp,
  PUBLIC_FONT_PRELOAD_HTML,
  RADIUS_SCALE_TABLES,
  renderThemeToggle,
  THEME_TOGGLE_CLIENT_SCRIPT,
  validateThemePackV2,
  VETTED_FONT_STACKS,
  type ThemePackV2,
} from "@limn/ui-core";
import { FOOTER_FIT_TEXT_SCRIPT, PUBLIC_CSS_FILENAME } from "@limn/ui-public";
import { escapeHtml, parseAsOfDate, sanitizeHttpUrl } from "../lib/html.js";
import { CSRF_CLEAR_SCRIPT } from "../lib/admin-api-client.js";
import { getCurrentPublicSettings, resolveOwnerDisplayName } from "../lib/owner-name.js";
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

function isDefaultPublicThemePack(pack?: Partial<ThemePackV2> | null): boolean {
  if (!pack) return true;
  const def = DEFAULT_PUBLIC_THEME_PACK;
  return (
    (pack.accent?.light || def.accent.light).toUpperCase() === def.accent.light &&
    (pack.accent?.dark || def.accent.dark).toUpperCase() === def.accent.dark &&
    (pack.density || def.density) === def.density &&
    (pack.radiusScale || def.radiusScale) === def.radiusScale &&
    (pack.fontFamily || def.fontFamily) === def.fontFamily
  );
}

function renderPublicAppearanceThemeStyle(
  settings: Record<string, unknown> | undefined,
  nonceAttr: string
): string {
  const rawPublic = (settings?.appearanceV2 as { public?: unknown } | undefined)?.public;
  if (!rawPublic || typeof rawPublic !== 'object') return '';
  const checked = validateThemePackV2(rawPublic);
  if (!checked.ok || isDefaultPublicThemePack(checked.pack)) return '';

  const p = checked.pack;
  const ramp = generateAccentRamp(p.accent);
  const lightDecls: string[] = [
    ...ACCENT_STEPS.map((s) => `${ACCENT_VAR_PREFIX}${s}: ${ramp[s]};`),
    `--pub-color-accent-primary: ${p.accent.light};`,
    `--pub-color-accent-ref-primary: ${p.accent.light};`,
    `--pub-color-accent-tint: ${ramp[50]};`,
    `--pub-color-accent-wash: color-mix(in srgb, ${p.accent.light} 8%, transparent);`,
    `--pub-color-accent-ink: ${ramp[800]};`,
  ];
  const darkDecls: string[] = [
    `--pub-color-accent-primary: ${p.accent.dark};`,
    `--pub-color-accent-ref-primary: ${p.accent.dark};`,
    `--pub-color-accent-tint: ${ramp[900]};`,
    `--pub-color-accent-wash: color-mix(in srgb, ${p.accent.dark} 13%, transparent);`,
    `--pub-color-accent-ink: ${ramp[200]};`,
  ];

  if (p.fontFamily !== DEFAULT_PUBLIC_THEME_PACK.fontFamily) {
    const stack = VETTED_FONT_STACKS[p.fontFamily];
    lightDecls.push(`--pub-font-family-ui: ${stack};`);
    lightDecls.push(`--pub-font-family-prose: ${stack};`);
  }
  if (p.radiusScale !== DEFAULT_PUBLIC_THEME_PACK.radiusScale) {
    const radiusVals = Object.values(RADIUS_SCALE_TABLES[p.radiusScale]);
    if (radiusVals[1]) lightDecls.push(`--pub-radius-card: ${radiusVals[1]};`);
    if (radiusVals[2]) lightDecls.push(`--pub-radius-panel-card: ${radiusVals[2]};`);
  }
  if (p.density !== DEFAULT_PUBLIC_THEME_PACK.density) {
    const densityVals = Object.values(DENSITY_PROXIMITY_TABLES[p.density]);
    if (densityVals[0]) lightDecls.push(`--pub-space-stack-xs: ${densityVals[0]};`);
    if (densityVals[1]) lightDecls.push(`--pub-space-stack-sm: ${densityVals[1]};`);
    if (densityVals[2]) lightDecls.push(`--pub-space-stack-md: ${densityVals[2]};`);
    if (densityVals[3]) lightDecls.push(`--pub-space-card-pad: ${densityVals[3]};`);
  }

  return `  <style id="pub-appearance-theme"${nonceAttr}>@layer user-theme { :root[data-lang="public"] { ${lightDecls.join(' ')} } :root[data-theme="dark"][data-lang="public"] { ${darkDecls.join(' ')} } }</style>\n`;
}

function compactInlineScript(src: string): string {
  let out = '';
  let i = 0;
  const n = src.length;
  let last = '';
  const isWord = (c: string) => /[A-Za-z0-9_$]/.test(c);
  while (i < n) {
    const ch = src[i];
    if (ch === "'" || ch === '"') {
      const q = ch;
      out += ch;
      i++;
      while (i < n) {
        const c = src[i];
        out += c;
        i++;
        if (c === '\\' && i < n) {
          out += src[i];
          i++;
        } else if (c === q) break;
      }
      last = q;
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (ch === '/' && '=(:,;!&|?[{}~+-*/^%\n'.includes(last || '(')) {
      out += ch;
      i++;
      let inClass = false;
      while (i < n) {
        const c = src[i];
        out += c;
        i++;
        if (c === '\\' && i < n) {
          out += src[i];
          i++;
        } else if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) break;
      }
      last = '/';
      continue;
    }
    if (ch === '=' && src[i + 1] === '=' && src[i + 2] === '=') {
      out += ' === ';
      last = ' ';
      i += 3;
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      let hasNl = false;
      while (i < n && (src[i] === ' ' || src[i] === '\t' || src[i] === '\r' || src[i] === '\n')) {
        if (src[i] === '\n') hasNl = true;
        i++;
      }
      const next = src[i] || '';
      if (hasNl && last && next && !'{([,;'.includes(last) && !'})];,.'.includes(next)) {
        out += '\n';
      } else if ((isWord(last) && isWord(next)) || (last === '+' && next === '+') || (last === '-' && next === '-')) {
        out += ' ';
      }
      continue;
    }
    out += ch;
    last = ch;
    i++;
  }
  return out;
}

const COMPACT_ADMIN_LOGOUT_SCRIPT = compactInlineScript(`(function() {
  var b = document.getElementById('btn-admin-logout');
  if (b) b.addEventListener('click', async function() {
    try { if (typeof window.apiClient === 'function') await window.apiClient('/api/auth/logout', { method: 'POST' }); } catch (_) {}
    try { ${CSRF_CLEAR_SCRIPT} sessionStorage.removeItem('lp_legacy_recovery_used'); } catch (_) {}
    window.location.href = '/admin/login';
  });
})();`);

const COMPACT_PUBLIC_INLINE_SCRIPT = compactInlineScript(`(function() {
  ${THEME_TOGGLE_CLIENT_SCRIPT}
  ${PUBLIC_SHELL_INTERACTION_SCRIPT}
  ${FOOTER_FIT_TEXT_SCRIPT}
  (function() {
    var p = new URLSearchParams(location.search).get('appearance');
    if (p && p !== 'none' && /^[a-z0-9-]+$/.test(p)) {
      var s = document.createElement('script');
      s.src = '/assets/js/appearance-runtime.js';
      document.head.appendChild(s);
    }
  })();
  document.addEventListener('click', function(ev) {
    var t = ev.target && ev.target.closest && ev.target.closest('.pub-embed-load-btn');
    var g = t && t.closest('.pub-embed-gate');
    var src = g && g.getAttribute('data-embed-state') !== 'loaded' && g.getAttribute('data-embed-src');
    if (!src) return;
    var f = document.createElement('iframe');
    f.className = 'pub-embed-frame';
    [['src', src], ['title', g.getAttribute('data-embed-title') || 'Embedded video'], ['referrerpolicy', 'no-referrer'], ['allow', 'fullscreen'], ['allowfullscreen', '']].forEach(function(a) { f.setAttribute(a[0], a[1]); });
    g.innerHTML = '';
    g.setAttribute('data-embed-state', 'loaded');
    g.appendChild(f);
  });
})();`);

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
  const publicThemeStyleHtml = renderPublicAppearanceThemeStyle(getCurrentPublicSettings(), nonceAttr);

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
${publicThemeStyleHtml}${options?.nonce ? `  <style${nonceAttr}>/* public-pack-csp-nonce */</style>\n` : ''}</head>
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
          <p class="pub-footer-attribution">Built with <a href="https://github.com/shiapenn/limn" rel="noopener noreferrer">Limn</a>, an open-source knowledge portfolio runtime created by shiapenn · <a href="https://github.com/shiapenn/limn/blob/main/LICENSE" rel="noopener noreferrer">Apache-2.0</a></p>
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
  <script${nonceAttr}>${isAdmin ? `${COMPACT_ADMIN_LOGOUT_SCRIPT}\n` : ''}${COMPACT_PUBLIC_INLINE_SCRIPT}</script>
${options?.clientScript ? `  <script type="module" src="${escapeHtml(options.clientScript)}"${nonceAttr}></script>\n` : ''}</body>
</html>`;
}
