import { createHash } from 'node:crypto';
import { Hono } from 'hono';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  validateAppearanceManifest,
  validateAppearanceZipEntries,
  CONTRAST_GATE_WARNING,
} from '@living-portfolio/core';

function computePackContentHash(files: Record<string, string>): string {
  const hash = createHash('sha256');
  for (const key of Object.keys(files).sort()) {
    hash.update(key);
    hash.update('\0');
    hash.update(files[key]);
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 16);
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../../../..');

interface LoadedPack {
  id: string;
  hash: string;
  manifest: Record<string, unknown>;
  files: Record<string, string>;
}

function loadPackFromDisk(packId: string): LoadedPack | null {
  if (!/^[a-z0-9-]+$/.test(packId)) return null;
  const candidateDirs = [
    process.env.DATA_DIR ? resolve(process.env.DATA_DIR, 'appearance', packId) : null,
    resolve(REPO_ROOT, 'examples/appearance', packId),
  ].filter(Boolean) as string[];

  for (const dir of candidateDirs) {
    const manifestPath = resolve(dir, 'manifest.json');
    if (!existsSync(manifestPath)) continue;
    try {
      const manifestRaw = readFileSync(manifestPath, 'utf8');
      const manifest = JSON.parse(manifestRaw) as Record<string, unknown>;
      const entryFile = String(manifest.entry || 'scene.frag');
      const shaderPath = resolve(dir, entryFile);
      if (!existsSync(shaderPath)) continue;
      const shaderRaw = readFileSync(shaderPath, 'utf8');
      const check = validateAppearanceManifest(manifest, Buffer.byteLength(shaderRaw, 'utf8'));
      if (!check.ok) continue;
      const files: Record<string, string> = {
        'manifest.json': manifestRaw,
        [entryFile]: shaderRaw,
      };
      const hash = computePackContentHash(files);
      return { id: packId, hash, manifest, files };
    } catch {
      continue;
    }
  }
  return null;
}

export function createAppearanceRoutes() {
  const routes = new Hono();

  // Content-hash immutable serving (ADR-027 Amendment 6); never exposes shader compile logs publicly (Amendment 5)
  routes.get('/api/appearance/packs/:id/:hash/:file', (c) => {
    const { id, hash, file } = c.req.param();
    if (!/^[a-z0-9-]+$/.test(id) || !/^[a-f0-9]{16}$/.test(hash) || !/^[a-z0-9._-]+$/i.test(file)) {
      return c.json({ error: 'Invalid pack asset request' }, 400);
    }
    const pack = loadPackFromDisk(id);
    if (!pack || pack.hash !== hash || !(file in pack.files)) {
      return c.json({ error: 'Pack asset not found' }, 404);
    }
    const contentType = file.endsWith('.json') ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8';
    c.header('Content-Type', contentType);
    c.header('Cache-Control', 'public, max-age=31536000, immutable');
    c.header('X-Content-Type-Options', 'nosniff');
    return c.body(pack.files[file]);
  });

  // Lookup active pack metadata (used only when a pack is explicitly enabled; never called for default 'none')
  routes.get('/api/appearance/packs/:id', (c) => {
    const id = c.req.param('id');
    const pack = loadPackFromDisk(id);
    if (!pack) return c.json({ error: 'Pack not found' }, 404);
    return c.json({
      id: pack.id,
      hash: pack.hash,
      entryUrl: `/api/appearance/packs/${pack.id}/${pack.hash}/${String(pack.manifest.entry)}`,
      manifestUrl: `/api/appearance/packs/${pack.id}/${pack.hash}/manifest.json`,
      manifest: pack.manifest,
    });
  });

  // Settings validation endpoint (returns contrast gate caveat wording per Section 6)
  routes.post('/api/settings/appearance/validate', async (c) => {
    const body = await c.req.json().catch(() => ({} as Record<string, unknown>));
    const zipEntries = Array.isArray(body.zipEntries) ? body.zipEntries : null;
    if (zipEntries) {
      const zipCheck = validateAppearanceZipEntries(zipEntries);
      if (!zipCheck.ok) {
        return c.json({ ok: false, errors: zipCheck.errors, contrastNote: CONTRAST_GATE_WARNING }, 400);
      }
    }
    const manifestCheck = validateAppearanceManifest(body.manifest, typeof body.shaderBytes === 'number' ? body.shaderBytes : undefined);
    return c.json(
      {
        ok: manifestCheck.ok,
        errors: manifestCheck.errors,
        contrastNote: CONTRAST_GATE_WARNING,
      },
      manifestCheck.ok ? 200 : 400
    );
  });

  return routes;
}
