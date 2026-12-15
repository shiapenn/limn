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

      // WP-19.3b: Appearance pack runtime — full-viewport fixed canvas behind all 3 columns & header,
      // opacity 0 & RAF stopped until timeline opens, 0.9s fade-in, 30fps idle, declarative motes strand.
      (function initAppearancePack() {
        var qs = new URLSearchParams(window.location.search);
        var packId = qs.get('appearance');
        if (!packId || packId === 'none' || !/^[a-z0-9-]+$/.test(packId)) return;
        var frozen = qs.get('appearance_frozen') === '1' || qs.get('freeze_appearance') === '1';
        var forceTravelling = qs.get('appearance_travelling') === '1';
        var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var paused = false;
        try { paused = localStorage.getItem('lp_pause_motion') === '1'; } catch (_) {}
        if (reduced) paused = true;

        var frame = document.getElementById('pub-frame');
        if (frame) frame.setAttribute('data-appearance-active', 'true');
        if (forceTravelling && frame) frame.setAttribute('data-travelling', 'true');

        var canvas = document.createElement('canvas');
        canvas.id = 'pub-appearance-canvas';
        canvas.className = 'pub-appearance-canvas';
        canvas.setAttribute('aria-hidden', 'true');
        canvas.setAttribute('data-visible', 'false');
        canvas.setAttribute('data-raf-running', 'false');
        document.body.prepend(canvas);

        var btn = document.createElement('button');
        btn.id = 'pub-pause-motion';
        btn.type = 'button';
        btn.className = 'pub-text-btn pub-pause-motion-btn';
        var syncBtn = function() {
          btn.textContent = paused ? 'Resume motion' : 'Pause motion';
          btn.setAttribute('aria-pressed', paused ? 'true' : 'false');
        };
        syncBtn();
        document.body.appendChild(btn);

        function hexToRgb01(hex) {
          var s = String(hex || '').replace(/^#/, '');
          if (s.length !== 6) return [0.5, 0.5, 0.5];
          return [
            parseInt(s.slice(0, 2), 16) / 255,
            parseInt(s.slice(2, 4), 16) / 255,
            parseInt(s.slice(4, 6), 16) / 255,
          ];
        }

        // Platform-owned declarative drifting-motes strand painter (ADR-027 Amendment 2, zero pack JS)
        function createMotesPainter(strandCfg) {
          var rail = document.getElementById('pub-time-rail');
          if (!rail || !strandCfg || strandCfg.kind !== 'motes') return null;
          var sc = document.createElement('canvas');
          sc.id = 'pub-strand-canvas';
          sc.className = 'pub-strand-canvas';
          sc.setAttribute('aria-hidden', 'true');
          sc.setAttribute('data-strand-kind', 'motes');
          rail.style.position = 'relative';
          rail.prepend(sc);
          var ctx = sc.getContext('2d');
          if (!ctx) return null;
          var seed = 7;
          var rnd = function() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
          var motes = [];
          for (var i = 0; i < 360; i++) {
            motes.push({
              at: rnd(),
              jitter: rnd() - 0.5,
              spread: rnd() < 0.1 ? 2.4 : 1,
              size: Math.pow(rnd(), 2.4) * (i < 100 ? 9 : 6) + 1,
              phase: rnd() * 7,
              rate: 0.2 + rnd() * 0.7,
            });
          }
          var sprite = null;
          var spriteInk = '';
          function getSprite(inkHex) {
            if (spriteInk === inkHex && sprite) return sprite;
            spriteInk = inkHex;
            var c = document.createElement('canvas');
            c.width = 48; c.height = 48;
            var g = c.getContext('2d');
            var grad = g.createRadialGradient(24, 24, 0, 24, 24, 24);
            grad.addColorStop(0, inkHex + 'ff');
            grad.addColorStop(0.4, inkHex + '80');
            grad.addColorStop(1, inkHex + '00');
            g.fillStyle = grad;
            g.fillRect(0, 0, 48, 48);
            sprite = c;
            return c;
          }
          return function paintStrand(time, energy, isDark) {
            var rect = rail.getBoundingClientRect();
            var w = Math.max(1, Math.floor(rect.width));
            var h = Math.max(1, Math.floor(rect.height));
            if (sc.width !== w || sc.height !== h) { sc.width = w; sc.height = h; }
            ctx.clearRect(0, 0, w, h);
            var inkHex = strandCfg.ink && (isDark ? strandCfg.ink.dark : strandCfg.ink.light);
            if (!inkHex) return;
            var sp = getSprite(inkHex);
            var marker = h * 0.36;
            var strandX = function(y) { return 32 + Math.sin(y * 0.026 + time * 0.31) * 4 + Math.sin(y * 0.071 - time * 0.47) * 2; };
            for (var j = 0; j < motes.length; j++) {
              var m = motes[j];
              var base = m.at * h;
              var y = base + Math.sin(time * m.rate + m.phase) * 3;
              if (y < -20 || y > h + 20) continue;
              var near = Math.exp(-Math.pow((y - marker) / 40, 2));
              var x = strandX(base) + m.jitter * m.spread * (8 + near * 12 + energy * 24);
              var sz = m.size * (1 + near * 0.7);
              var st = sz * (1 + energy * 5 * m.rate);
              ctx.globalAlpha = (y < marker - 6 ? 0.1 : 0.36) + near * 0.2;
              ctx.drawImage(sp, x - sz, y - st, sz * 2, st * 2);
            }
            var mx = strandX(marker);
            ctx.globalAlpha = 0.5;
            ctx.drawImage(sp, mx - 22, marker - 22, 44, 44);
            ctx.globalAlpha = 0.75;
            for (var k = 0; k < 4; k++) {
              var ang = time * (0.7 + k * 0.23) + k * 2.1;
              var reach = 2 + k + energy * 12;
              var osz = 9 - k + energy * 3;
              ctx.drawImage(sp, mx + Math.cos(ang) * reach - osz, marker + Math.sin(ang * 1.3) * reach - osz, osz * 2, osz * 2);
            }
            sc.setAttribute('data-strand-rendered', 'true');
          };
        }

        fetch('/api/appearance/packs/' + encodeURIComponent(packId))
          .then(function(r) { return r.ok ? r.json() : null; })
          .then(function(meta) {
            if (!meta || !meta.entryUrl) return;
            var manifest = meta.manifest || {};
            var resScale = typeof manifest.resolution === 'number' ? manifest.resolution : 0.5;
            var paintStrand = createMotesPainter(manifest.strand);

            return fetch(meta.entryUrl).then(function(r) { return r.ok ? r.text() : ''; }).then(function(fragSrc) {
              if (!fragSrc) return;
              var gl = canvas.getContext('webgl', { preserveDrawingBuffer: frozen });
              if (!gl) { canvas.setAttribute('data-gl-status', 'unavailable'); return; }
              var vsSrc = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
              var header = 'precision mediump float;uniform vec2 u_resolution;uniform float u_time,u_velocity,u_energy,u_since,u_distance,u_dark,p_swirl,p_ripple;uniform vec3 u_base,u_color_a,u_color_b;\\n';
              var compile = function(type, src) {
                var sh = gl.createShader(type);
                gl.shaderSource(sh, src);
                gl.compileShader(sh);
                return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
              };
              var vs = compile(gl.VERTEX_SHADER, vsSrc);
              var fs = compile(gl.FRAGMENT_SHADER, header + fragSrc);
              if (!vs || !fs) { canvas.setAttribute('data-gl-status', 'compile-failed'); return; }
              var prog = gl.createProgram();
              gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
              if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.setAttribute('data-gl-status', 'link-failed'); return; }
              gl.useProgram(prog);
              var buf = gl.createBuffer();
              gl.bindBuffer(gl.ARRAY_BUFFER, buf);
              gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
              var loc = gl.getAttribLocation(prog, 'p');
              gl.enableVertexAttribArray(loc);
              gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
              var u = function(name) { return gl.getUniformLocation(prog, name); };

              var rafId = 0;
              var fadeOutTimer = 0;
              var start = performance.now();
              var lastDraw = 0;

              var isTimelineOpen = function() {
                if (frozen) return true;
                return Boolean(frame && frame.getAttribute('data-timeline-open') === 'true');
              };

              var renderOnce = function(now) {
                var dpr = Math.min(window.devicePixelRatio || 1, 2) * resScale;
                var w = Math.max(1, Math.floor(window.innerWidth * dpr));
                var h = Math.max(1, Math.floor(window.innerHeight * dpr));
                if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
                var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
                var ov = manifest.overlay && (isDark ? manifest.overlay.dark : manifest.overlay.light);
                if (ov && frame) {
                  if (typeof ov.page === 'number') frame.style.setProperty('--pub-overlay-page', ov.page + '%');
                  if (typeof ov.travelling === 'number') frame.style.setProperty('--pub-overlay-travelling', ov.travelling + '%');
                  if (typeof ov.side === 'number') frame.style.setProperty('--pub-overlay-side', ov.side + '%');
                }
                var travelling = forceTravelling || Boolean(frame && frame.getAttribute('data-travelling') === 'true');
                var t = frozen ? 1.2 : (now - start) / 1000;
                var vel = frozen ? 0.25 : (travelling ? 0.45 : 0.0);
                var energy = frozen ? 0.35 : (travelling ? 0.65 : 0.0);
                var since = frozen ? 0.6 : (travelling ? 0.4 : 5.0);
                var dist = frozen ? 0.45 : (travelling ? 1.8 : 0.2);

                var colorsRoot = manifest.colors && (isDark ? manifest.colors.dark : manifest.colors.light);
                var baseRgb = colorsRoot ? hexToRgb01(colorsRoot.base) : (isDark ? [0.039, 0.039, 0.075] : [0.957, 0.957, 0.973]);
                var stopIdx = travelling ? 1 : 2;
                var pair = colorsRoot && colorsRoot.stops && colorsRoot.stops[stopIdx];
                var c1 = pair ? hexToRgb01(pair[0]) : (isDark ? [0.239, 0.133, 0.4] : [0.835, 0.725, 0.949]);
                var c2 = pair ? hexToRgb01(pair[1]) : (isDark ? [0.604, 0.447, 0.863] : [0.635, 0.506, 0.863]);

                gl.uniform2f(u('u_resolution'), w, h);
                gl.uniform1f(u('u_time'), t);
                gl.uniform1f(u('u_velocity'), vel);
                gl.uniform1f(u('u_energy'), energy);
                gl.uniform1f(u('u_since'), since);
                gl.uniform1f(u('u_distance'), dist);
                gl.uniform1f(u('u_dark'), isDark ? 1.0 : 0.0);
                gl.uniform1f(u('p_swirl'), (manifest.params && manifest.params.swirl && manifest.params.swirl.default) || 1.0);
                gl.uniform1f(u('p_ripple'), (manifest.params && manifest.params.ripple && manifest.params.ripple.default) || 1.0);
                gl.uniform3f(u('u_base'), baseRgb[0], baseRgb[1], baseRgb[2]);
                gl.uniform3f(u('u_color_a'), c1[0], c1[1], c1[2]);
                gl.uniform3f(u('u_color_b'), c2[0], c2[1], c2[2]);
                gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
                canvas.setAttribute('data-gl-status', 'rendered');
                if (paintStrand && isTimelineOpen()) paintStrand(t, energy, isDark);
              };

              var stopLoop = function() {
                if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
                canvas.setAttribute('data-raf-running', 'false');
              };

              var tick = function(now) {
                var travelling = forceTravelling || Boolean(frame && frame.getAttribute('data-travelling') === 'true');
                // 30 fps idle throttle when not travelling (Section 6)
                if (travelling || now - lastDraw >= 33.33 || lastDraw === 0) {
                  lastDraw = now;
                  renderOnce(now);
                }
                if (!frozen && !paused && !reduced) {
                  rafId = requestAnimationFrame(tick);
                  canvas.setAttribute('data-raf-running', 'true');
                } else {
                  stopLoop();
                }
              };

              var syncLifecycle = function() {
                var open = isTimelineOpen();
                if (fadeOutTimer) { clearTimeout(fadeOutTimer); fadeOutTimer = 0; }
                if (open) {
                  canvas.setAttribute('data-visible', 'true');
                  if (frame) frame.setAttribute('data-appearance-visible', 'true');
                  renderOnce(performance.now());
                  if (!frozen && !paused && !reduced && !rafId) {
                    lastDraw = 0;
                    rafId = requestAnimationFrame(tick);
                    canvas.setAttribute('data-raf-running', 'true');
                  }
                } else {
                  canvas.setAttribute('data-visible', 'false');
                  if (frame) frame.setAttribute('data-appearance-visible', 'false');
                  // Keep loop running only during 0.9s fade-out, then stop RAF completely
                  if (rafId) {
                    fadeOutTimer = setTimeout(stopLoop, 920);
                  } else {
                    stopLoop();
                  }
                }
              };

              btn.addEventListener('click', function() {
                paused = !paused;
                try { localStorage.setItem('lp_pause_motion', paused ? '1' : '0'); } catch (_) {}
                syncBtn();
                if (paused) stopLoop(); else syncLifecycle();
              });

              if (frame && typeof MutationObserver !== 'undefined') {
                var mo = new MutationObserver(function() { syncLifecycle(); });
                mo.observe(frame, { attributes: true, attributeFilter: ['data-timeline-open', 'data-travelling'] });
              }
              if (typeof MutationObserver !== 'undefined') {
                var tmo = new MutationObserver(function() { if (isTimelineOpen()) renderOnce(performance.now()); });
                tmo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
              }

              // Initial sync: stays opacity 0 & RAF stopped until timeline opens (unless frozen)
              syncLifecycle();
            });
          })
          .catch(function() {});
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
