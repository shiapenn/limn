#!/usr/bin/env node
/**
 * WP-21.0 Idempotent Rename Script: Living Portfolio -> Limn (V139, K179)
 * Usage:
 *   node scripts/rename-limn.mjs --apply   # apply idempotent rename across non-exempt files
 *   node scripts/rename-limn.mjs --check   # verify 0 residual occurrences outside rename-exceptions.md
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const APPLY = process.argv.includes('--apply');
const CHECK = process.argv.includes('--check');

const BINARY_RE = /\.(png|jpg|jpeg|gif|webp|ico|woff2|woff|ttf|pdf|zip|gz|tar|sqlite|db)$/i;

/** Historical records & backward-compat shims listed in docs/rename-exceptions.md */
export function isExemptPath(rel) {
  const norm = rel.replace(/\\/g, '/');
  if (norm === 'docs/rename-exceptions.md') return true;
  if (norm === 'scripts/rename-limn.mjs') return true;
  if (norm === 'CHANGELOG.md' || norm === 'docs/governance/CHANGELOG.md') return true;
  if (norm === 'docs/doc-registry.json' || norm === 'docs/INDEX.md') return true;
  if (norm === 'docs/governance/DR-AUD-001.md') return true; // Frozen checksum governance record
  if (norm === 'packages/config/src/index.ts') return true; // K180 deprecated LIVING_PORTFOLIO_* alias
  if (norm === 'apps/api/src/conformance/wp21-0-rename-to-limn.conformance.test.ts') return true;
  if (/^docs\/execution-reports\//.test(norm)) return true;
  if (/^docs\/handovers\//.test(norm)) return true;
  if (/^docs\/adr\/ADR-\d+/.test(norm)) return true;
  if (/^docs\/audits\//.test(norm)) return true;
  if (/^docs\/plans\//.test(norm)) return true;
  if (norm === 'pnpm-lock.yaml') return true;
  return false;
}

const REPLACEMENTS = [
  [/@living-portfolio\//g, '@limn/'],
  [/LIVING_PORTFOLIO_/g, 'LIMN_'],
  [/LIVING_PORTFOLIO/g, 'LIMN'],
  [/The Living Portfolio/g, 'Limn'],
  [/Living Portfolio/g, 'Limn'],
  [/LivingPortfolio/g, 'Limn'],
  [/Living_Portfolio/g, 'Limn'],
  [/living-portfolio/g, 'limn'],
  [/living_portfolio/g, 'limn'],
  [/living portfolio/gi, 'Limn'],
];

const RESIDUAL_RE = /living[-_ ]?portfolio/gi;

function getTrackedFiles(cwd = ROOT) {
  return execSync('git ls-files', { cwd, encoding: 'utf8' })
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function scanResiduals(cwd = ROOT) {
  const files = getTrackedFiles(cwd);
  const hits = [];
  for (const rel of files) {
    if (isExemptPath(rel) || BINARY_RE.test(rel)) continue;
    const full = resolve(cwd, rel);
    if (!existsSync(full) || statSync(full).isDirectory()) continue;
    const content = readFileSync(full, 'utf8');
    const matches = content.match(RESIDUAL_RE);
    if (matches && matches.length > 0) {
      hits.push({ file: rel, count: matches.length, sample: matches.slice(0, 3) });
    }
  }
  return hits;
}

function applyRename() {
  const files = getTrackedFiles(ROOT);
  let touched = 0;
  for (const rel of files) {
    if (isExemptPath(rel) || BINARY_RE.test(rel)) continue;
    const full = resolve(ROOT, rel);
    if (!existsSync(full) || statSync(full).isDirectory()) continue;
    const orig = readFileSync(full, 'utf8');
    let next = orig;
    for (const [pattern, replacement] of REPLACEMENTS) {
      next = next.replace(pattern, replacement);
    }
    if (next !== orig) {
      writeFileSync(full, next, 'utf8');
      touched++;
    }
  }
  console.log(`✓ Applied Limn rename across ${touched} tracked file(s).`);
}

if (APPLY) {
  applyRename();
}
if (CHECK || !APPLY) {
  const hits = scanResiduals(ROOT);
  const total = hits.reduce((sum, h) => sum + h.count, 0);
  if (total > 0) {
    console.error(`✗ [WP-21.0 K179] Found ${total} residual living-portfolio occurrence(s) across ${hits.length} file(s):`);
    for (const h of hits.slice(0, 20)) {
      console.error(`  - ${h.file}: ${h.count} (${h.sample.join(', ')})`);
    }
    process.exit(1);
  }
  console.log('✓ [WP-21.0 K179] 0 residual living-portfolio occurrences outside docs/rename-exceptions.md.');
}
