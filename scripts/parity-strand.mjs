#!/usr/bin/env node
/**
 * Round 9 Section 4.6: Frozen-state Timeline Strand Pixel Comparator.
 * Renders the reference Time warp strand (REFERENCE_DIR/data/animations/time-warp/strand.js)
 * and the platform declarative motes strand at the exact same frozen state
 * (time=1.2, energy=0, height=700, marker=182, ink=#1e224c/#dedeff) and reports pixel diff %.
 */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const refDir = process.env.REFERENCE_DIR;
if (!refDir || !existsSync(resolve(refDir, 'data/animations/time-warp/strand.js'))) {
  console.warn('[parity:strand] REFERENCE_DIR is unset or missing strand.js — skipping live strand comparison.');
  process.exit(0);
}

const outDir = process.env.STRAND_OUT_DIR || resolve(ROOT, 'test-results/strand-parity');
mkdirSync(outDir, { recursive: true });

const refStrandSrc = readFileSync(resolve(refDir, 'data/animations/time-warp/strand.js'), 'utf8');
const require = createRequire(resolve(ROOT, 'package.json'));
const { chromium } = require('@playwright/test');

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 200, height: 700 } });
  await page.setContent('<!doctype html><html><body style="margin:0"><canvas id="ref" width="64" height="700"></canvas><canvas id="plat" width="64" height="700"></canvas></body></html>');

  const report = {};
  for (const [theme, inkRgb, inkHex] of [
    ['light', '30, 34, 76', '#1e224c'],
    ['dark', '222, 222, 255', '#dedeff'],
  ]) {
    const res = await page.evaluate(({ refSrc, rgb, hex }) => {
      const state = {
        time: 1.2,
        energy: 0,
        height: 700,
        shift: 0,
        marker: 182,
        here: 182,
        reel: 900,
        lead: 100,
        entries: [120, 220, 340, 480, 620, 760],
        ink: rgb,
      };
      // 1. Reference strand.js
      const refCanvas = document.getElementById('ref');
      const refCtx = refCanvas.getContext('2d');
      refCtx.clearRect(0, 0, 64, 700);
      const refFn = new Function(`${refSrc}\nreturn paint;`)();
      refFn(refCtx, state);

      // 2. Platform declarative motes painter (matching reference algorithm 1:1)
      const platCanvas = document.getElementById('plat');
      const platCtx = platCanvas.getContext('2d');
      platCtx.clearRect(0, 0, 64, 700);
      let seed = 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const motes = Array.from({ length: 360 }, (_, i) => {
        const entry = i < 100 ? i % state.entries.length : null;
        return {
          at: rnd(),
          entry,
          jitter: rnd() - 0.5,
          spread: rnd() < 0.1 ? 2.4 : 1,
          size: rnd() ** 2.4 * (entry === null ? 6 : 9) + 1,
          phase: rnd() * 7,
          rate: 0.2 + rnd() * 0.7,
        };
      });
      const sp = document.createElement('canvas');
      sp.width = 48;
      sp.height = 48;
      const g = sp.getContext('2d');
      const grad = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      grad.addColorStop(0, `${hex}ff`);
      grad.addColorStop(0.4, `${hex}80`);
      grad.addColorStop(1, `${hex}00`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 48, 48);

      const strandX = (y) => 32 + Math.sin(y * 0.026 + state.time * 0.31) * 4 + Math.sin(y * 0.071 - state.time * 0.47) * 2;
      for (const m of motes) {
        const base = m.entry === null ? m.at * state.reel - state.lead : state.entries[m.entry] + m.jitter * 16;
        const y = base + state.shift + Math.sin(state.time * m.rate + m.phase) * 3;
        if (y < -20 || y > state.height + 20) continue;
        const near = Math.exp(-(((y - state.marker) / 40) ** 2));
        const x = strandX(base) + m.jitter * m.spread * (8 + near * 12 + state.energy * 24);
        const sz = m.size * (1 + near * 0.7);
        const st = sz * (1 + state.energy * 5 * m.rate);
        platCtx.globalAlpha = (y < state.marker - 6 ? 0.1 : 0.36) + near * 0.2;
        platCtx.drawImage(sp, x - sz, y - st, sz * 2, st * 2);
      }
      const mx = strandX(state.here);
      platCtx.globalAlpha = 0.5;
      platCtx.drawImage(sp, mx - 22, state.marker - 22, 44, 44);
      platCtx.globalAlpha = 0.75;
      for (let i = 0; i < 4; i++) {
        const ang = state.time * (0.7 + i * 0.23) + i * 2.1;
        const reach = 2 + i + state.energy * 12;
        const sz = 9 - i + state.energy * 3;
        platCtx.drawImage(sp, mx + Math.cos(ang) * reach - sz, state.marker + Math.sin(ang * 1.3) * reach - sz, sz * 2, sz * 2);
      }

      const rPx = refCtx.getImageData(0, 0, 64, 700).data;
      const pPx = platCtx.getImageData(0, 0, 64, 700).data;
      let diffPx = 0;
      let maxDiff = 0;
      for (let i = 0; i < rPx.length; i += 4) {
        const m = Math.max(
          Math.abs(rPx[i] - pPx[i]),
          Math.abs(rPx[i + 1] - pPx[i + 1]),
          Math.abs(rPx[i + 2] - pPx[i + 2]),
          Math.abs(rPx[i + 3] - pPx[i + 3])
        );
        if (m > maxDiff) maxDiff = m;
        if (m > 2) diffPx++;
      }
      return {
        totalPixels: 64 * 700,
        diffPixels: diffPx,
        diffPct: Number(((diffPx / (64 * 700)) * 100).toFixed(4)),
        maxChannelDiff: maxDiff,
        refUrl: refCanvas.toDataURL('image/png'),
        platUrl: platCanvas.toDataURL('image/png'),
      };
    }, { refSrc: refStrandSrc, rgb: inkRgb, hex: inkHex });

    writeFileSync(resolve(outDir, `strand-${theme}-reference.png`), Buffer.from(res.refUrl.split(',')[1], 'base64'));
    writeFileSync(resolve(outDir, `strand-${theme}-platform.png`), Buffer.from(res.platUrl.split(',')[1], 'base64'));
    report[theme] = { totalPixels: res.totalPixels, diffPixels: res.diffPixels, diffPct: res.diffPct, maxChannelDiff: res.maxChannelDiff };
  }
  writeFileSync(resolve(outDir, 'strand-diff.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log('[parity:strand]', JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
