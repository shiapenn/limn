/**
 * WP-19.3b: platform-owned Appearance runtime (ADR-027). Served as a separate same-origin script at
 * /assets/js/appearance-runtime.js and loaded ONLY when ?appearance=<pack> is present, so the default
 * public page carries zero appearance bytes (Round 6 contract; WP-16.N 10 KB public JS budget).
 */
export const APPEARANCE_RUNTIME_JS = `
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
  // Matches reference strand.js geometry: dedicated 64px left lane, marker at 26% height, entry-gathered motes.
  function createMotesPainter(strandCfg) {
    var rail = document.getElementById('pub-time-rail');
    var host = document.getElementById('pub-track') || rail;
    if (!host || !strandCfg || strandCfg.kind !== 'motes') return null;
    var sc = document.createElement('canvas');
    sc.id = 'pub-strand-canvas';
    sc.className = 'pub-strand-canvas';
    sc.setAttribute('aria-hidden', 'true');
    sc.setAttribute('data-strand-kind', 'motes');
    sc.style.position = 'absolute';
    sc.style.left = '0';
    sc.style.top = '0';
    sc.style.width = 'var(--pub-space-atmosphere)';
    sc.style.height = '100%';
    sc.style.pointerEvents = 'none';
    host.style.position = 'relative';
    host.prepend(sc);
    if (rail) rail.classList.add('pub-has-strand');
    var ctx = sc.getContext('2d');
    if (!ctx) return null;
    var seed = 7;
    var rnd = function() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    var motes = [];
    for (var i = 0; i < 360; i++) {
      var gathered = i < 100;
      motes.push({
        at: rnd(),
        gathered: gathered,
        entryIdx: i % 16,
        jitter: rnd() - 0.5,
        spread: rnd() < 0.1 ? 2.4 : 1,
        size: Math.pow(rnd(), 2.4) * (gathered ? 9 : 6) + 1,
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
      var rect = host.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = 64;
      var h = Math.max(1, Math.floor(rect.height));
      if (sc.width !== Math.floor(w * dpr) || sc.height !== Math.floor(h * dpr)) {
        sc.width = Math.floor(w * dpr);
        sc.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      var inkHex = strandCfg.ink && (isDark ? strandCfg.ink.dark : strandCfg.ink.light);
      if (!inkHex) return;
      var sp = getSprite(inkHex);
      var marker = h * 0.26;
      var nodes = host.querySelectorAll('[data-strata-node="entry"], .pub-node');
      var entryYs = [];
      for (var n = 0; n < nodes.length; n++) {
        var nr = nodes[n].getBoundingClientRect();
        if (nr.height > 0) entryYs.push(nr.top - rect.top + 14);
      }
      var strandX = function(y) { return 32 + Math.sin(y * 0.026 + time * 0.31) * 4 + Math.sin(y * 0.071 - time * 0.47) * 2; };
      for (var j = 0; j < motes.length; j++) {
        var m = motes[j];
        var base = (m.gathered && entryYs.length > 0)
          ? (entryYs[m.entryIdx % entryYs.length] + m.jitter * 18)
          : (m.at * h);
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
`;
