import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  validateAppearanceManifest,
  validateAppearanceZipEntries,
  CONTRAST_GATE_WARNING,
} from '@living-portfolio/core';
import { InMemoryPortfolioRepository } from '@living-portfolio/db';
import { createApp } from '../app.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../../../..');

describe('WP-19.3b Appearance Pack Runtime & ADR-027 Amendments', () => {
  it('validates examples/appearance/time-warp manifest and shader against contract v1 + Amendment 4 offset firstStop', () => {
    const manifest = JSON.parse(readFileSync(resolve(ROOT, 'examples/appearance/time-warp/manifest.json'), 'utf8'));
    const shader = readFileSync(resolve(ROOT, 'examples/appearance/time-warp/scene.frag'), 'utf8');
    const res = validateAppearanceManifest(manifest, Buffer.byteLength(shader, 'utf8'));
    expect(res.ok, res.errors.join('; ')).toBe(true);
    // Also accepts absolute year firstStop
    const absRes = validateAppearanceManifest({ ...manifest, colors: { ...manifest.colors, firstStop: 2021.5 } }, 1024);
    expect(absRes.ok).toBe(true);
  });

  it('Amendment 2: allows declarative motes strand and rejects pack JS strand.entry in contract v1', () => {
    const manifest = JSON.parse(readFileSync(resolve(ROOT, 'examples/appearance/time-warp/manifest.json'), 'utf8'));
    expect(manifest.strand).toEqual({ kind: 'motes', ink: { light: '#1e224c', dark: '#dedeff' } });
    expect(validateAppearanceManifest(manifest, 1024).ok).toBe(true);
    const codeStrand = { ...manifest, strand: { entry: 'strand.js', ink: { light: '#1e224c', dark: '#dedeff' } } };
    const rejected = validateAppearanceManifest(codeStrand, 1024);
    expect(rejected.ok).toBe(false);
    expect(rejected.errors.some((e) => e.includes('strand.entry'))).toBe(true);
  });

  it('Amendment 3: rejects zip-slip (.., absolute path), symlinks, duplicate names, >8 files, and >256KB bombs while reading', () => {
    expect(validateAppearanceZipEntries([{ name: '../evil.frag', size: 100 }]).ok).toBe(false);
    expect(validateAppearanceZipEntries([{ name: '/etc/passwd', size: 100 }]).ok).toBe(false);
    expect(validateAppearanceZipEntries([{ name: 'link.frag', size: 10, isSymlink: true }]).ok).toBe(false);
    expect(validateAppearanceZipEntries([{ name: 'scene.frag', size: 100 }, { name: 'scene.frag', size: 100 }]).ok).toBe(false);
    const tooMany = Array.from({ length: 9 }, (_, i) => ({ name: `f${i}.txt`, size: 10 }));
    expect(validateAppearanceZipEntries(tooMany).ok).toBe(false);
    expect(validateAppearanceZipEntries([{ name: 'bomb.frag', size: 300 * 1024 }]).ok).toBe(false);
    expect(validateAppearanceZipEntries([{ name: 'manifest.json', size: 1024 }, { name: 'scene.frag', size: 4096 }]).ok).toBe(true);
  });

  it('Amendment 6 & 5: serves time-warp assets at content-hash URL with immutable cache header and no compile log leak', async () => {
    const repo = new InMemoryPortfolioRepository();
    const { app } = createApp(repo);
    const metaRes = await app.request('/api/appearance/packs/time-warp');
    expect(metaRes.status).toBe(200);
    const meta = (await metaRes.json()) as { id: string; hash: string; entryUrl: string };
    expect(meta.entryUrl).toMatch(/^\/api\/appearance\/packs\/time-warp\/[a-f0-9]{16}\/scene\.frag$/);

    const assetRes = await app.request(meta.entryUrl);
    expect(assetRes.status).toBe(200);
    expect(assetRes.headers.get('cache-control')).toContain('immutable');
    expect(assetRes.headers.get('x-content-type-options')).toBe('nosniff');
    const text = await assetRes.text();
    expect(text).toContain('gl_FragColor');
    expect(CONTRAST_GATE_WARNING).toBe('The contrast gate at upload does not prove readability of the rendered shader.');
  });
});
