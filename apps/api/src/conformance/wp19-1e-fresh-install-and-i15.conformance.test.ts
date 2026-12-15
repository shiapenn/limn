import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { InMemoryPortfolioRepository } from '@living-portfolio/db';
import { STRINGS_EN } from '@living-portfolio/web';
import { loadConfig } from '@living-portfolio/config';
import { createApp } from '../app.js';
import { mountBundledWeb } from '../adapter/bundled-web.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../../../..');

function extractMainTextNodes(html: string): string[] {
  const startIdx = html.search(/<main\b/i);
  const endIdx = html.search(/<\/main>/i);
  const body = startIdx >= 0 && endIdx > startIdx ? html.slice(startIdx, endIdx) : html;
  const out: string[] = [];
  let inTag = false;
  let skipTag: string | null = null;
  let tagBuf = '';
  let textBuf = '';
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '<') {
      if (!skipTag && textBuf.trim()) out.push(textBuf);
      textBuf = '';
      inTag = true;
      tagBuf = '';
    } else if (ch === '>' && inTag) {
      inTag = false;
      const lower = tagBuf.trim().toLowerCase();
      if (skipTag) {
        if (lower === `/${skipTag}`) skipTag = null;
      } else if (lower.startsWith('script') || lower.startsWith('style') || lower.startsWith('svg')) {
        const name = lower.split(/[\s/]/)[0];
        if (!lower.endsWith('/')) skipTag = name;
      }
    } else if (inTag) {
      tagBuf += ch;
    } else if (!skipTag) {
      textBuf += ch;
    }
  }
  if (!skipTag && textBuf.trim()) out.push(textBuf);
  const ENTITY_MAP: Record<string, string> = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&#39;': "'",
    '&quot;': '"',
  };
  return out
    .map((s) =>
      s
        .replace(/&(amp|lt|gt|quot|#39);/g, (m) => ENTITY_MAP[m] ?? m)
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean);
}

describe('WP-19.1e: Fresh Install Empty States & Invariant I15 String Provenance (K174, K176)', () => {
  it('K174: fresh install (0 entries, default config) renders unified empty template on About/Work/Writing/Build/Home, zero Ask buttons in empties, no outcome tabs, and disabled Ask composer', async () => {
    const emptyRepo = new InMemoryPortfolioRepository();
    const { app } = createApp(emptyRepo, { bundledWeb: true, bundledWebAdapter: mountBundledWeb });

    const routes: Array<[string, string]> = [
      ['home', '/'],
      ['about', '/about'],
      ['work', '/work'],
      ['writing', '/writing'],
      ['build', '/build'],
    ];

    const pages: Record<string, string> = {};
    for (const [name, route] of routes) {
      const res = await app.request(route);
      expect(res.status, `${route} should return 200`).toBe(200);
      pages[name] = await res.text();
    }

    for (const [name, html] of Object.entries(pages)) {
      const mainMatch = /<main[\s\S]*?>([\s\S]*?)<\/main>/i.exec(html);
      const mainHtml = mainMatch ? mainMatch[1] : html;
      // Exactly ONE EmptyState per fresh-install page
      const emptyMatches = mainHtml.match(/data-c="EmptyState"/g) ?? [];
      expect(emptyMatches.length, `${name} should render exactly 1 EmptyState`).toBe(1);
      expect(mainHtml, `${name} should use unified empty title`).toContain('Nothing published yet');
      // Zero Ask buttons or cross-links inside empty state
      expect(mainHtml, `${name} empty must not contain Ask button`).not.toContain('href="/?ask=1"');
      expect(mainHtml, `${name} empty must not contain Explore Technical Work`).not.toContain('Explore Technical Work');
      // Zero outcome tabs when 0 entries
      expect(mainHtml, `${name} must not render outcome tabs`).not.toContain('Outcome:');
      // Ask panel shows disabled composer with reason
      expect(html, `${name} Ask panel must disable composer on 0 entries`).toContain('Questions open once entries are published.');
      expect(html, `${name} Ask panel must mark data-has-entries="false"`).toContain('data-has-entries="false"');
    }

    // Home must not render fake default statement or empty Recent/Featured/Pinned headings
    expect(pages.home).not.toContain('data-home-section="statement"');
    expect(pages.home).not.toContain('data-home-section="recent"');
    expect(pages.home).not.toContain('data-home-section="featured"');
    expect(pages.home).not.toContain('data-home-section="pinned"');
  });

  it('K176 (Invariant I15): every visible <main> text node on fresh install traces to strings catalog, vocabulary.json, or owner config (allowlist <= 5)', async () => {
    const emptyRepo = new InMemoryPortfolioRepository();
    const { app } = createApp(emptyRepo, { bundledWeb: true, bundledWebAdapter: mountBundledWeb });
    const cfg = loadConfig();
    const vocab = JSON.parse(readFileSync(resolve(ROOT, 'docs/design/contract/vocabulary.json'), 'utf8'));

    // Build provenance set from STRINGS_EN + vocabulary.json + owner config
    const knownStrings = new Set<string>();
    const collectStrings = (obj: unknown) => {
      if (typeof obj === 'string') {
        knownStrings.add(obj.trim());
      } else if (Array.isArray(obj)) {
        obj.forEach(collectStrings);
      } else if (obj && typeof obj === 'object') {
        Object.values(obj).forEach(collectStrings);
      }
    };
    collectStrings(STRINGS_EN);
    collectStrings(vocab);
    knownStrings.add(cfg.PUBLIC_SITE_NAME);
    knownStrings.add(cfg.PUBLIC_OWNER_NAME);
    knownStrings.add(`${cfg.PUBLIC_SITE_NAME} — ${cfg.PUBLIC_OWNER_NAME}`);
    for (const sec of vocab.publicSections || []) {
      knownStrings.add(STRINGS_EN.publicEmpty.descriptionTemplate.replace('{Section}', sec.label));
    }

    const routes: Array<[string, string]> = [
      ['home', '/'],
      ['about', '/about'],
      ['work', '/work'],
      ['writing', '/writing'],
      ['build', '/build'],
    ];

    const untraced: string[] = [];
    const rawSnakeKeys: string[] = [];
    for (const [pageName, route] of routes) {
      const res = await app.request(route);
      const html = await res.text();
      // Round 7 owner directive: canonical public footer must not carry unofficial fork notice
      expect(html.toLowerCase(), `${pageName} footer must not contain unofficial fork notice`).not.toContain('unofficial fork');
      const nodes = extractMainTextNodes(html);
      for (const node of nodes) {
        if (/\b[a-z]+_[a-z0-9_]+\b/.test(node)) {
          rawSnakeKeys.push(`${pageName}: "${node}"`);
        }
        if (!knownStrings.has(node)) {
          untraced.push(`${pageName}: "${node}"`);
        }
      }
    }

    // I15: zero untraced text nodes and zero raw snake_case keys on fresh install (allowlist = 0 <= 5)
    expect(rawSnakeKeys, `Raw snake_case keys in public text: ${JSON.stringify(rawSnakeKeys)}`).toEqual([]);
    expect(untraced, `Untraced fresh-install text nodes: ${JSON.stringify(untraced)}`).toEqual([]);
  });

  it('Rule 5 (Test hooks never ship): production web/api bundles contain zero scenario trigger strings', () => {
    const forbidden = ['Show no-answer state', 'Show rate-limit state'];
    const targets = [
      resolve(ROOT, 'apps/web/dist/layouts/public-panels.js'),
      resolve(ROOT, 'apps/web/dist/pages/public/entry.js'),
      resolve(ROOT, 'apps/api/dist/routes/ask.js'),
    ];
    for (const file of targets) {
      const content = readFileSync(file, 'utf8');
      for (const needle of forbidden) {
        expect(content, `${file} must not ship test hook "${needle}"`).not.toContain(needle);
      }
    }
  });
});
