#!/usr/bin/env node
/**
 * Round 9 Section 5.2: Duration-balanced Playwright CI Shard Planner.
 * Splits tests/e2e/*.spec.ts into:
 *   - `baselines`: Linux pixel baseline job (baselines-linux.spec.ts)
 *   - `census-1`, `census-2`: Browsing-only census & visual audit jobs, balanced by duration
 *   - `shard-1`..`shard-4`: Functional & journey specs packed via LPT (longest-processing-time-first)
 *     using ci/shard-durations.json so slowest shard <= 1.3x mean and 100% of spec files are covered.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(process.cwd());
const E2E_DIR = resolve(ROOT, 'tests/e2e');
const DURATIONS_PATH = resolve(ROOT, 'ci/shard-durations.json');

const BASELINE_SPECS = new Set(['baselines-linux.spec.ts']);
const CENSUS_SPECS = new Set([
  'wp16-c-component-census.spec.ts',
  'wp16-f-census.spec.ts',
  'wp16-g-census.spec.ts',
  'wp16-h-census.spec.ts',
  'wp16-i-census.spec.ts',
  'wp16-j-census.spec.ts',
  'wp16-k-census.spec.ts',
  'wp16-l-census.spec.ts',
  'wp16-m-public-census.spec.ts',
  'wp16-r-style-census.spec.ts',
  'wp16-s-system-census.spec.ts',
  'wp17-9-content-and-ink-census.spec.ts',
  'wp17-12-hierarchy-workflow-census.spec.ts',
  'wp17-13-design-audit.spec.ts',
  'wp17-14-closed-world-audit.spec.ts',
  'wp17-15-visual-system-audit.spec.ts',
  'wp17-16-alignment-actions-audit.spec.ts',
  'wp18-10-corrective-audit.spec.ts',
  'wp18-11-corrective-audit.spec.ts',
]);

function loadDurations() {
  if (!existsSync(DURATIONS_PATH)) return {};
  const parsed = JSON.parse(readFileSync(DURATIONS_PATH, 'utf8'));
  return parsed.files || {};
}

function lptPack(items, bucketCount) {
  const buckets = Array.from({ length: bucketCount }, () => ({ files: [], totalMs: 0 }));
  const sorted = [...items].sort((a, b) => b.durationMs - a.durationMs || a.file.localeCompare(b.file));
  for (const item of sorted) {
    buckets.sort((a, b) => a.totalMs - b.totalMs);
    buckets[0].files.push(item.file);
    buckets[0].totalMs += item.durationMs;
  }
  for (const b of buckets) b.files.sort();
  return buckets;
}

export function computePlan(shardCount = 3, censusCount = 4) {
  const allSpecs = readdirSync(E2E_DIR)
    .filter((f) => f.endsWith('.spec.ts'))
    .sort();
  const durations = loadDurations();
  const knownMs = Object.values(durations).map((d) => Number(d.durationMs) || 1000).sort((a, b) => a - b);
  const defaultMs = knownMs.length > 0 ? knownMs[Math.floor(knownMs.length / 2)] : 2000;

  const withDur = (file) => ({ file, durationMs: Number(durations[file]?.durationMs) || defaultMs });

  const baselineItems = allSpecs.filter((f) => BASELINE_SPECS.has(f)).map(withDur);
  const censusItems = allSpecs.filter((f) => !BASELINE_SPECS.has(f) && CENSUS_SPECS.has(f)).map(withDur);
  const functionalItems = allSpecs.filter((f) => !BASELINE_SPECS.has(f) && !CENSUS_SPECS.has(f)).map(withDur);

  const censusBuckets = lptPack(censusItems, censusCount);
  const shardBuckets = lptPack(functionalItems, shardCount);

  const jobs = {
    baselines: {
      files: baselineItems.map((i) => i.file),
      totalMs: baselineItems.reduce((s, i) => s + i.durationMs, 0),
    },
  };
  censusBuckets.forEach((b, idx) => {
    jobs[`census-${idx + 1}`] = b;
  });
  shardBuckets.forEach((b, idx) => {
    jobs[`shard-${idx + 1}`] = b;
  });

  return { allSpecs, jobs };
}

const args = process.argv.slice(2);
const jobIdx = args.indexOf('--job');
const verify = args.includes('--verify');
const { allSpecs, jobs } = computePlan(3, 4);

if (jobIdx !== -1 && args[jobIdx + 1]) {
  const jobName = args[jobIdx + 1];
  const job = jobs[jobName];
  if (!job) {
    console.error(`Unknown job "${jobName}". Valid jobs: ${Object.keys(jobs).join(', ')}`);
    process.exit(1);
  }
  console.log(job.files.map((f) => `tests/e2e/${f}`).join(' '));
} else if (verify) {
  const seen = new Set();
  const dupes = [];
  for (const [name, job] of Object.entries(jobs)) {
    for (const f of job.files) {
      if (seen.has(f)) dupes.push(`${name}:${f}`);
      seen.add(f);
    }
  }
  const missing = allSpecs.filter((f) => !seen.has(f));
  const extra = Array.from(seen).filter((f) => !allSpecs.includes(f));
  if (dupes.length || missing.length || extra.length) {
    console.error('Shard plan coverage mismatch:', { dupes, missing, extra });
    process.exit(1);
  }
  const shardTotals = Object.entries(jobs)
    .filter(([k]) => k.startsWith('shard-'))
    .map(([, v]) => v.totalMs);
  const shardMean = shardTotals.reduce((a, b) => a + b, 0) / shardTotals.length;
  const shardMax = Math.max(...shardTotals);
  const ratio = shardMean > 0 ? shardMax / shardMean : 1;

  console.log(`Verified 100% coverage: ${seen.size}/${allSpecs.length} spec files across ${Object.keys(jobs).length} jobs (0 dupes, 0 missing).`);
  for (const [name, job] of Object.entries(jobs)) {
    console.log(`  ${name.padEnd(10)} ${String(job.files.length).padStart(2)} files  ${(job.totalMs / 1000).toFixed(1)}s`);
  }
  console.log(`Functional shard balance: max/mean = ${ratio.toFixed(2)}x (target <= 1.30x)`);
  if (ratio > 1.3) {
    console.error(`Shard balance ratio ${ratio.toFixed(2)}x exceeds 1.30x target!`);
    process.exit(1);
  }
} else {
  console.log(JSON.stringify(jobs, null, 2));
}
