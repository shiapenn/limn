#!/usr/bin/env node
/**
 * Round 9 Section 5.1: Playwright CI Shard Duration Reporter.
 * Reads Playwright JSON reports (from --files or the last 5 CI runs via `gh`)
 * and prints setup time, test time, 10 slowest files per shard, and per-file totals.
 * Optionally writes `ci/shard-durations.json` with `--write-durations <path>`.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

function parseArgs(argv) {
  const out = { files: [], runs: 5, writeDurations: null, workflow: 'CI & Audit Conformance Gate' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--files' && argv[i + 1]) out.files = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--runs' && argv[i + 1]) out.runs = Math.max(1, Number(argv[++i]) || 5);
    else if (a === '--write-durations' && argv[i + 1]) out.writeDurations = argv[++i];
    else if (a === '--workflow' && argv[i + 1]) out.workflow = argv[++i];
  }
  return out;
}

function collectSuiteFiles(suites, fileMap, parentFile = '') {
  for (const s of suites || []) {
    const file = s.file || parentFile;
    for (const spec of s.specs || []) {
      const specFile = spec.file || file;
      let dur = 0;
      let tests = 0;
      for (const t of spec.tests || []) {
        tests++;
        for (const r of t.results || []) {
          dur += Number(r.duration) || 0;
        }
      }
      if (specFile) {
        const key = basename(specFile);
        const cur = fileMap.get(key) || { durationMs: 0, tests: 0 };
        cur.durationMs += dur;
        cur.tests += tests;
        fileMap.set(key, cur);
      }
    }
    if (s.suites) collectSuiteFiles(s.suites, fileMap, file);
  }
}

function parseJsonReport(filePath) {
  const raw = JSON.parse(readFileSync(filePath, 'utf8'));
  const fileMap = new Map();
  collectSuiteFiles(raw.suites || [], fileMap);
  const totalTestMs = Array.from(fileMap.values()).reduce((sum, v) => sum + v.durationMs, 0);
  const totalTests = Array.from(fileMap.values()).reduce((sum, v) => sum + v.tests, 0);
  const wallMs = Number(raw.stats?.duration) || totalTestMs;
  return { fileMap, totalTestMs, totalTests, wallMs };
}

function msToSec(ms) {
  return `${(ms / 1000).toFixed(1)}s`;
}

function fetchRecentCiRuns(workflow, limit) {
  const json = execFileSync(
    'gh',
    ['run', 'list', '--workflow', workflow, '--status', 'completed', '--limit', String(limit), '--json', 'databaseId,headBranch,conclusion,createdAt,updatedAt'],
    { encoding: 'utf8' }
  );
  return JSON.parse(json);
}

function fetchRunJobTimings(runId) {
  const json = execFileSync('gh', ['run', 'view', String(runId), '--json', 'jobs'], { encoding: 'utf8' });
  const { jobs } = JSON.parse(json);
  return (jobs || [])
    .filter((j) => /Playwright E2E|Playwright Census|Playwright Baselines/i.test(j.name))
    .map((j) => {
      const started = Date.parse(j.startedAt);
      const completed = Date.parse(j.completedAt);
      const totalSec = Number.isFinite(started) && Number.isFinite(completed) ? (completed - started) / 1000 : 0;
      const runStep = (j.steps || []).find((st) => /Run Playwright/i.test(st.name));
      let testSec = 0;
      if (runStep && runStep.startedAt && runStep.completedAt) {
        testSec = (Date.parse(runStep.completedAt) - Date.parse(runStep.startedAt)) / 1000;
      }
      const setupSec = Math.max(0, totalSec - testSec);
      return { name: j.name, conclusion: j.conclusion, totalSec, setupSec, testSec };
    });
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const combined = new Map(); // file -> { samples: number[], tests: number }
  const shardSummaries = [];

  if (opts.files.length > 0) {
    for (const f of opts.files) {
      const abs = resolve(process.cwd(), f);
      const parsed = parseJsonReport(abs);
      shardSummaries.push({ label: basename(abs), ...parsed });
      for (const [spec, data] of parsed.fileMap.entries()) {
        const entry = combined.get(spec) || { samples: [], tests: data.tests };
        entry.samples.push(data.durationMs);
        entry.tests = Math.max(entry.tests, data.tests);
        combined.set(spec, entry);
      }
    }
  } else {
    const runs = fetchRecentCiRuns(opts.workflow, opts.runs);
    console.log(`## Last ${runs.length} CI Runs (${opts.workflow})\n`);
    console.log('| Run ID | Branch | Job | Setup | Test | Total | Status |');
    console.log('| --- | --- | --- | ---: | ---: | ---: | --- |');
    const tmp = mkdtempSync(join(tmpdir(), 'pw-shard-report-'));
    try {
      for (const r of runs) {
        const jobs = fetchRunJobTimings(r.databaseId);
        for (const j of jobs) {
          console.log(`| ${r.databaseId} | ${r.headBranch} | ${j.name} | ${j.setupSec.toFixed(0)}s | ${j.testSec.toFixed(0)}s | ${j.totalSec.toFixed(0)}s | ${j.conclusion} |`);
        }
        const runDir = join(tmp, String(r.databaseId));
        mkdirSync(runDir, { recursive: true });
        try {
          execFileSync('gh', ['run', 'download', String(r.databaseId), '--dir', runDir, '-p', 'playwright-json-*'], { stdio: 'ignore' });
          const walk = (dir) => {
            for (const ent of readdirSync(dir, { withFileTypes: true })) {
              const p = join(dir, ent.name);
              if (ent.isDirectory()) walk(p);
              else if (ent.name.endsWith('.json')) {
                const parsed = parseJsonReport(p);
                shardSummaries.push({ label: `${r.databaseId}/${ent.name}`, ...parsed });
                for (const [spec, data] of parsed.fileMap.entries()) {
                  const entry = combined.get(spec) || { samples: [], tests: data.tests };
                  entry.samples.push(data.durationMs);
                  entry.tests = Math.max(entry.tests, data.tests);
                  combined.set(spec, entry);
                }
              }
            }
          };
          walk(runDir);
        } catch {
          // Older runs without uploaded JSON reports still contribute job-level setup/test timings above.
        }
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }

  for (const s of shardSummaries) {
    const slowest = Array.from(s.fileMap.entries())
      .sort((a, b) => b[1].durationMs - a[1].durationMs)
      .slice(0, 10);
    console.log(`\n### ${s.label} — ${s.totalTests} tests, test=${msToSec(s.totalTestMs)}, wall=${msToSec(s.wallMs)}`);
    console.log('| File | Tests | Duration |');
    console.log('| --- | ---: | ---: |');
    for (const [file, info] of slowest) {
      console.log(`| ${file} | ${info.tests} | ${msToSec(info.durationMs)} |`);
    }
  }

  if (combined.size > 0) {
    const sorted = Array.from(combined.entries())
      .map(([file, info]) => {
        const avgMs = Math.round(info.samples.reduce((a, b) => a + b, 0) / info.samples.length);
        return { file, tests: info.tests, avgMs };
      })
      .sort((a, b) => b.avgMs - a.avgMs);

    console.log(`\n## Per-File Totals (${sorted.length} files)`);
    console.log('| File | Tests | Avg Duration |');
    console.log('| --- | ---: | ---: |');
    for (const row of sorted.slice(0, 20)) {
      console.log(`| ${row.file} | ${row.tests} | ${msToSec(row.avgMs)} |`);
    }

    if (opts.writeDurations) {
      const outPath = resolve(process.cwd(), opts.writeDurations);
      mkdirSync(dirname(outPath), { recursive: true });
      const payload = {
        generatedAt: new Date().toISOString(),
        source: opts.files.length > 0 ? 'playwright-json' : 'ci-last-5-runs',
        files: Object.fromEntries(sorted.map((r) => [r.file, { durationMs: r.avgMs, tests: r.tests }])),
      };
      writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`);
      console.log(`\nWrote ${sorted.length} file durations to ${opts.writeDurations}`);
    }
  }
}

main();
