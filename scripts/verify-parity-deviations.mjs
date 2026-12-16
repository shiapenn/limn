#!/usr/bin/env node
/**
 * Round 9 Section 4.7: Parity deviation registry gate (K191).
 * Fails if any entry in docs/design/parity-deviations.json lacks `key`, `reason`, `vNumber`,
 * OR if any deviation exists on a PR that does not carry the `parity-deviation-approved` label.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const REGISTRY_PATH = resolve(process.cwd(), 'docs/design/parity-deviations.json');
if (!existsSync(REGISTRY_PATH)) {
  console.error('[PARITY-DEVIATIONS] Missing docs/design/parity-deviations.json');
  process.exit(1);
}

const data = JSON.parse(readFileSync(REGISTRY_PATH, 'utf8'));
const deviations = Array.isArray(data.deviations) ? data.deviations : [];
const errors = [];

for (const [idx, d] of deviations.entries()) {
  if (!d || typeof d !== 'object') {
    errors.push(`Entry #${idx} is not an object.`);
    continue;
  }
  if (typeof d.key !== 'string' || !d.key.trim()) errors.push(`Entry #${idx} missing non-empty key.`);
  if (typeof d.reason !== 'string' || d.reason.trim().length < 8) errors.push(`Entry "${d.key || idx}" missing reason.`);
  if (typeof d.vNumber !== 'string' || !/^V\d+/.test(d.vNumber.trim())) errors.push(`Entry "${d.key || idx}" missing valid vNumber (e.g. V150).`);
}

// On PR CI runs, any non-empty deviation registry requires the `parity-deviation-approved` label set by L
if (deviations.length > 0 && process.env.GITHUB_EVENT_PATH && existsSync(process.env.GITHUB_EVENT_PATH)) {
  try {
    const evt = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
    const pr = evt.pull_request;
    if (pr) {
      const labels = (pr.labels || []).map((l) => l.name);
      if (!labels.includes('parity-deviation-approved')) {
        errors.push(`docs/design/parity-deviations.json has ${deviations.length} entry/entries, but PR #${pr.number} is missing required label "parity-deviation-approved".`);
      }
    }
  } catch (err) {
    errors.push(`Could not read GITHUB_EVENT_PATH: ${err.message}`);
  }
}

if (errors.length > 0) {
  console.error('✗ Parity deviation registry check FAILED:');
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`✓ Parity deviation registry check PASSED (${deviations.length} registered deviations).`);
